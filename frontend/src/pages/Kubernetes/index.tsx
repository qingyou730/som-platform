import { useState } from 'react';
import ClusterListPage from './ClusterListPage';
import ClusterFormModal from './ClusterFormModal';

export default function KubernetesPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const handleOpenModal = () => {
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
  };

  const handleSuccess = () => {
    // Refresh is handled by the list page via query invalidation
  };

  return (
    <div className="page-shell">
      <ClusterListPage
        onSuccess={handleOpenModal}
      />
      <ClusterFormModal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        onSuccess={handleSuccess}
      />
    </div>
  );
}
