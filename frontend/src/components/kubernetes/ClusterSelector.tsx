import { Tag } from '../ui/shadcn-compat';
import type { Cluster } from '../../api/kubernetes';
import { Select } from '../ui/shadcn-compat';

interface ClusterSelectorProps {
  clusters: Cluster[];
  selected: number | null;
  onChange: (id: number) => void;
  loading?: boolean;
}

export function ClusterSelector({ clusters, selected, onChange, loading }: ClusterSelectorProps) {
  return (
    <Select
      value={selected}
      onChange={onChange}
      placeholder="选择集群"
      loading={loading}
      style={{ minWidth: 200 }}
    >
      {clusters.map((c) => (
        <Select.Option key={c.id} value={c.id}>
          {c.name}
          {c.labels && c.labels.length > 0 && (
            <span style={{ marginLeft: 8, color: '#9ca3af' }}>
              {c.labels.map((l) => (
                <Tag key={l} style={{ marginLeft: 4 }}>
                  {l}
                </Tag>
              ))}
            </span>
          )}
        </Select.Option>
      ))}
    </Select>
  );
}
