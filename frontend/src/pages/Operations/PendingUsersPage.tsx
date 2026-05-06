import { Navigate } from 'react-router-dom';

export default function PendingUsersPage() {
  return <Navigate to="/operations/users?tab=pending" replace />;
}
