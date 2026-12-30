import { Navigate, useParams } from 'react-router-dom';
import { useItem, usePieces } from './api';
import { findPiece, unitDetailPath } from './barcode';
import { Head, LinkButton, Page, Problem, Wait } from './kit';

/** A scan route never renders or loads the separate print-card screen. */
export default function ScanPage() {
  const { code = '' } = useParams();
  const pieces = usePieces();
  const piece = findPiece(pieces.data ?? [], code);
  const q = useItem(piece?.assetId);
  if (!pieces.data || pieces.isFetching || pieces.error) return <Wait q={pieces} />;
  const notFound = <Page><Head title="Asset not found" back={{ to: '/inventory', label: 'Inventory' }} /><Problem>No active item has the code "{code}".</Problem><LinkButton to="/barcodes">Scan again</LinkButton></Page>;
  if (!piece) return notFound;
  if (!q.data || q.isFetching || q.error) return <Wait q={q} />;
  const unit = q.data.units.find((u) => u.id === piece.id);
  if (!unit) return notFound;
  return <Navigate to={unitDetailPath(q.data.id, unit.id, unit.pcId)} replace />;
}
