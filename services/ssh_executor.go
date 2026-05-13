package services

import (
	"context"
	"fmt"
	"time"

	"som-platform/models"

	"golang.org/x/crypto/ssh"
)

// SSHExecutor handles SSH script execution on remote hosts
type SSHExecutor struct {
	credService *CredentialService
	timeout     time.Duration
}

// NewSSHExecutor creates a new SSHExecutor
func NewSSHExecutor(credService *CredentialService) *SSHExecutor {
	return &SSHExecutor{
		credService: credService,
		timeout:     defaultSSHTimeout,
	}
}

// ExecuteScriptResult contains the result of a script execution
type ExecuteScriptResult struct {
	Output   string
	ExitCode int
	Error    error
}

// ExecuteScript executes a script on a remote host using the provided credential
// Returns output, exit code, and error
func (e *SSHExecutor) ExecuteScript(ctx context.Context, host *models.Host, cred *models.Credential, script *models.Script) (string, int, error) {
	// Decrypt credential secret
	password, err := e.credService.DecryptSecret(cred)
	if err != nil {
		return "", -1, fmt.Errorf("failed to decrypt credential: %w", err)
	}

	// Build SSH auth method
	var auth SSHAuthMethod
	switch cred.Type {
	case models.CredentialTypePassword:
		auth = PasswordAuth{Password: password}
	case models.CredentialTypePrivateKey:
		auth = PrivateKeyAuth{PrivateKey: password}
	default:
		return "", -1, fmt.Errorf("unknown credential type: %s", cred.Type)
	}

	// Build SSH client config
	config := &ssh.ClientConfig{
		User:            cred.Username,
		Auth:            auth.Auth(),
		HostKeyCallback: ssh.InsecureIgnoreHostKey(),
		Timeout:         e.timeout,
	}

	// Connect to host
	addr := fmt.Sprintf("%s:%d", host.Hostname, host.Port)
	client, err := ssh.Dial("tcp", addr, config)
	if err != nil {
		return "", -1, fmt.Errorf("failed to connect to %s: %w", addr, err)
	}
	defer client.Close()

	// Create session
	session, err := client.NewSession()
	if err != nil {
		return "", -1, fmt.Errorf("failed to create session: %w", err)
	}
	defer session.Close()

	// Execute script using interpreter with heredoc (anti-shell-injection per security requirements)
	// Use interpreter directly, NOT bash -c (D-02 from Phase 3 context)
	cmd := fmt.Sprintf("%s << 'SCRIPT_EOF'\n%s\nSCRIPT_EOF", script.Interpreter, script.Content)

	// Execute with context support
	// Use Output() instead of Run() to properly capture stdout from heredoc commands
	done := make(chan struct {
		output []byte
		exitErr error
	}, 1)
	go func() {
		// Output() runs the command and returns the combined stdout+stderr
		out, err := session.Output(cmd)
		done <- struct {
			output []byte
			exitErr error
		}{output: out, exitErr: err}
	}()

	select {
	case <-ctx.Done():
		session.Close()
		return "", -1, ctx.Err()
	case r := <-done:
		if r.exitErr != nil {
			// Check if it's an exit error
			if exitErr, ok := r.exitErr.(*ssh.ExitError); ok {
				return string(r.output), exitErr.ExitStatus(), nil
			}
			return string(r.output), -1, fmt.Errorf("execution failed: %w", r.exitErr)
		}
		return string(r.output), 0, nil
	}
}

// ExecuteScriptOnHost executes a script on a host using its default credential
func (e *SSHExecutor) ExecuteScriptOnHost(ctx context.Context, host *models.Host, script *models.Script) (string, int, error) {
	if host.DefaultCredID == nil {
		return "", -1, fmt.Errorf("host has no default credential")
	}

	cred, err := e.credService.GetCredential(*host.DefaultCredID)
	if err != nil {
		return "", -1, fmt.Errorf("failed to get default credential: %w", err)
	}

	return e.ExecuteScript(ctx, host, cred, script)
}

// buildSSHAuthMethods builds SSH auth methods from credential
func (e *SSHExecutor) buildSSHAuthMethods(cred *models.Credential) ([]ssh.AuthMethod, error) {
	password, err := e.credService.DecryptSecret(cred)
	if err != nil {
		return nil, err
	}

	switch cred.Type {
	case models.CredentialTypePassword:
		return []ssh.AuthMethod{ssh.Password(password)}, nil
	case models.CredentialTypePrivateKey:
		signer, err := ssh.ParsePrivateKey([]byte(password))
		if err != nil {
			return nil, err
		}
		return []ssh.AuthMethod{ssh.PublicKeys(signer)}, nil
	default:
		return nil, fmt.Errorf("unknown credential type")
	}
}

// truncateOutput truncates output to a maximum length for storage
func truncateOutput(output string, maxLen int) string {
	if len(output) <= maxLen {
		return output
	}
	return output[:maxLen] + fmt.Sprintf("\n... (truncated, total %d bytes)", len(output))
}
