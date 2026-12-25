import { Navigate, useParams } from 'react-router-dom';
import { spotForStretchArea } from '../engine/body/bodyMap';

// An old link to a stretch group (/stretches/:areaId) opens the matching spot on Lichaam, or Lichaam itself if the
// group is gone.
export function StretchAreaRedirect() {
  const { areaId } = useParams<{ areaId: string }>();
  const spot = spotForStretchArea(areaId);
  return <Navigate to={spot ? `/lichaam/${spot.id}` : '/lichaam'} replace />;
}
