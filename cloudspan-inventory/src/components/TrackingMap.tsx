import React from "react";
import { Truck, Warehouse, MapPin } from "lucide-react";
import { Map, MapMarker, MarkerContent, MarkerPopup, MapRoute, MapControls } from "@/components/ui/map";

export const getCoordinates = (locationName: string): [number, number] => {
  const normalized = (locationName || "").toLowerCase().trim();
  if (normalized.includes("mumbai")) return [72.8777, 19.0760];
  if (normalized.includes("bangalore") || normalized.includes("banglore")) return [77.5946, 12.9716];
  if (normalized.includes("delhi")) return [77.2090, 28.6139];
  if (normalized.includes("pune")) return [73.8567, 18.5204];
  if (normalized.includes("chennai")) return [80.2707, 13.0827];
  if (normalized.includes("hyderabad")) return [78.4867, 17.3850];
  if (normalized.includes("kolkata")) return [88.3639, 22.5726];
  
  return [72.8777, 19.0760];
};

interface TrackingPoint {
  latitude: number;
  longitude: number;
  status: string;
  timestamp: string;
}

interface TrackingMapProps {
  movementId: number;
  fromLocation: string;
  toLocation: string;
  trackingPoints: TrackingPoint[];
}

const TrackingMap: React.FC<TrackingMapProps> = ({
  movementId,
  fromLocation,
  toLocation,
  trackingPoints,
}) => {
  const startCoords = getCoordinates(fromLocation);
  
  let endCoords = getCoordinates(toLocation);
  if (startCoords[0] === endCoords[0] && startCoords[1] === endCoords[1]) {
    endCoords = [startCoords[0] + 0.05, startCoords[1] + 0.03];
  }

  // Calculate map center: latest tracking point, or source coordinates
  const centerCoords: [number, number] = trackingPoints.length > 0
    ? [trackingPoints[trackingPoints.length - 1].longitude, trackingPoints[trackingPoints.length - 1].latitude]
    : startCoords;

  const routeCoordinates = trackingPoints.map(p => [p.longitude, p.latitude] as [number, number]);
  const latestPoint = trackingPoints[trackingPoints.length - 1];

  return (
    <div className="space-y-4">
      {/* Map Container */}
      <div className="relative w-full h-[380px] rounded-xl border border-border shadow-md overflow-hidden bg-muted">
        <Map
          center={centerCoords}
          zoom={12}
          className="w-full h-full"
        >
          {/* Source Marker */}
          <MapMarker longitude={startCoords[0]} latitude={startCoords[1]}>
            <MarkerContent>
              <div className="flex items-center justify-center w-8 h-8 rounded-full bg-emerald-500 text-white shadow-lg border border-white">
                <Warehouse className="h-4 w-4" />
              </div>
            </MarkerContent>
            <MarkerPopup>
              <div><strong>Source:</strong> {fromLocation}</div>
            </MarkerPopup>
          </MapMarker>

          {/* Destination Marker */}
          <MapMarker longitude={endCoords[0]} latitude={endCoords[1]}>
            <MarkerContent>
              <div className="flex items-center justify-center w-8 h-8 rounded-full bg-rose-500 text-white shadow-lg border border-white">
                <MapPin className="h-4 w-4" />
              </div>
            </MarkerContent>
            <MarkerPopup>
              <div><strong>Destination:</strong> {toLocation}</div>
            </MarkerPopup>
          </MapMarker>

          {/* Delivery Partner Marker (only if there are valid points) */}
          {trackingPoints.length > 0 && latestPoint && (
            <MapMarker longitude={latestPoint.longitude} latitude={latestPoint.latitude}>
              <MarkerContent>
                <div className="flex items-center justify-center w-9 h-9 rounded-full bg-blue-600 text-white shadow-xl border-2 border-white animate-pulse">
                  <Truck className="h-5 w-5" />
                </div>
              </MarkerContent>
              <MarkerPopup>
                <div>
                  <strong>Current Location</strong>
                  <br />
                  Status: <span className="text-blue-500 font-semibold">{latestPoint.status}</span>
                  <br />
                  Time: {new Date(latestPoint.timestamp).toLocaleTimeString()}
                </div>
              </MarkerPopup>
            </MapMarker>
          )}

          {/* Route Path (Historical line connecting actual tracking points, or dashed guideline if no points exist) */}
          <MapRoute
            coordinates={routeCoordinates.length > 0 ? routeCoordinates : [startCoords, endCoords]}
            color={routeCoordinates.length > 0 ? "#3b82f6" : "#94a3b8"}
            width={4}
            dashArray={routeCoordinates.length > 0 ? undefined : [4, 4]}
          />

          <MapControls position="top-right" showZoom={true} />
        </Map>

        {/* Real-time overlay status badge */}
        <div className="absolute top-3 left-3 z-10 bg-background/95 backdrop-blur-sm border px-3 py-1.5 rounded-lg shadow-sm text-xs font-semibold flex items-center gap-2">
          <span className={`w-2.5 h-2.5 rounded-full ${trackingPoints.length > 0 ? "bg-blue-500 animate-ping" : "bg-muted-foreground"}`} />
          {trackingPoints.length > 0 ? (
            <span>Status: <span className="text-blue-500 font-bold">{latestPoint.status}</span></span>
          ) : (
            <span className="text-muted-foreground">Tracking Not Started</span>
          )}
        </div>
      </div>
    </div>
  );
};

export default TrackingMap;
