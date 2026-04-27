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
    <div className="p-6 bg-gray-50 min-h-[calc(100vh-64px)]">
      <ClusterListPage
        isModalOpen={isModalOpen}
        onClose={handleCloseModal}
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
