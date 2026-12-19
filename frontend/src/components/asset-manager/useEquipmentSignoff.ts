import { toast } from '@/components/ui/toast';
import { useDownloadSignoffMutation, type Employee } from '../../services/api/employees.api';

export function useEquipmentSignoff() {
  const [request, { isLoading, originalArgs }] = useDownloadSignoffMutation();

  async function downloadSignoff({ id, name }: Employee) {
    const { error } = await request({ id, name });
    if (error) {
      toast.add({
        title: 'Could not download equipment sign-off',
        description:
          'status' in error && error.status === 409
            ? 'This employee has no assigned equipment.'
            : 'Please try again.',
        type: 'error',
      });
    }
  }

  return { downloadSignoff, downloadingId: isLoading ? originalArgs?.id : undefined };
}
