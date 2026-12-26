import { Detail } from '../../dashboard/detail'

export function DriverOrderDetail({ id, onClose }: { id: string; onClose(): void }) {
  return <Detail onClose={onClose}>{id}</Detail>
}
