import React, { useState, useEffect } from "react";
import { ArrowLeftRight, ArrowUp, ArrowDown, RotateCcw, Search, Plus, Download, Loader2, RefreshCw, SlidersHorizontal, MapPin } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import AddMovementDialog from "@/components/dialogs/AddMovementDialog";
import ExportDialog from "@/components/dialogs/ExportDialog";
import FilterDropdown from "@/components/dialogs/FilterDropdown";
import { useMovements, enrichMovementsWithProductInfo, useDeleteMovement, type StockMovement } from "@/hooks/useMovements";
import { useInventory } from "@/hooks/useInventory";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import TrackingMap, { getCoordinates } from "@/components/TrackingMap";
import apiClient from "@/api/client";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";

const typeIcon: Record<string, React.ReactNode> = {
  IN:        <ArrowDown className="h-4 w-4 text-success" />,
  OUT:       <ArrowUp className="h-4 w-4 text-destructive" />,
  TRANSFER:  <ArrowLeftRight className="h-4 w-4 text-info" />,
  RETURNED:  <RotateCcw className="h-4 w-4 text-warning" />,
  INBOUND:   <ArrowDown className="h-4 w-4 text-success" />,
  OUTBOUND:  <ArrowUp className="h-4 w-4 text-destructive" />,
};

const typeStyle: Record<string, string> = {
  IN:        "bg-success/10 text-success",
  OUT:       "bg-destructive/10 text-destructive",
  TRANSFER:  "bg-info/10 text-info",
  RETURNED:  "bg-warning/10 text-warning",
  INBOUND:   "bg-success/10 text-success",
  OUTBOUND:  "bg-destructive/10 text-destructive",
};

const typeOptions = [
  { label: "Inbound / IN", value: "IN" },
  { label: "Outbound / OUT", value: "OUT" },
  { label: "Transfer", value: "TRANSFER" },
  { label: "Return", value: "RETURNED" },
];

interface TrackingPoint {
  latitude: number;
  longitude: number;
  status: string;
  timestamp: string;
}

const MovementsPage: React.FC = () => {
  const { data: rawMovements = [], isLoading, isError, refetch } = useMovements();
  const { data: inventoryData } = useInventory();
  const inventoryItems = inventoryData?.content ?? [];

  const movements = enrichMovementsWithProductInfo(rawMovements, inventoryItems);

  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [typeFilter, setTypeFilter] = useState<string[]>([]);

  // Tracking states
  const [selectedMovement, setSelectedMovement] = useState<StockMovement | null>(null);
  const [isTrackingOpen, setIsTrackingOpen] = useState(false);
  const [trackingPoints, setTrackingPoints] = useState<TrackingPoint[]>([]);

  // Manual Coordinates inputs
  const [manualCoords, setManualCoords] = useState<{ latitude: number; longitude: number }>({ latitude: 0, longitude: 0 });
  const [manualStatus, setManualStatus] = useState<string>("IN_TRANSIT");
  const [isPublishing, setIsPublishing] = useState(false);

  const deleteMovement = useDeleteMovement();

  const handleDelete = async (id: number) => {
    if (window.confirm("Are you sure you want to delete this stock movement and its tracking history?")) {
      try {
        await deleteMovement.mutateAsync(id);
        toast.success("Movement deleted successfully");
        refetch();
      } catch (err: any) {
        toast.error(err?.response?.data?.message || "Failed to delete movement");
      }
    }
  };

  const handlePublishUpdate = async () => {
    if (!selectedMovement) return;
    setIsPublishing(true);
    try {
      await apiClient.post(`/api/v1/movements/${selectedMovement.id}/tracking`, {
        latitude: manualCoords.latitude,
        longitude: manualCoords.longitude,
        status: manualStatus,
        timestamp: new Date().toISOString(),
      });
      toast.success("Location update published to Kafka");
      fetchTrackingHistory(selectedMovement.id);
      setManualCoords({ latitude: 0, longitude: 0 });
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to publish tracking update");
    } finally {
      setIsPublishing(false);
    }
  };

  // Fetch location history
  const fetchTrackingHistory = async (id: number) => {
    try {
      const res = await apiClient.get(`/api/v1/movements/${id}/tracking`);
      setTrackingPoints(res.data || []);
    } catch (e) {
      console.error("Failed to fetch tracking history", e);
    }
  };

  // Poll tracking updates (every 8 seconds, ONLY when drawer is open)
  useEffect(() => {
    if (!isTrackingOpen || !selectedMovement) {
      setTrackingPoints([]);
      return;
    }

    fetchTrackingHistory(selectedMovement.id);

    const interval = setInterval(() => {
      fetchTrackingHistory(selectedMovement.id);
    }, 8000); // 8-second interval

    return () => clearInterval(interval);
  }, [isTrackingOpen, selectedMovement]);

  const filtered = movements.filter((m) => {
    const matchSearch = (m.productName ?? "").toLowerCase().includes(search.toLowerCase()) ||
                        (m.sku ?? "").toLowerCase().includes(search.toLowerCase()) ||
                        String(m.id).includes(search);
    const matchType = typeFilter.length === 0 || typeFilter.includes(m.movementType);
    return matchSearch && matchType;
  });

  if (isLoading) return (
    <div className="p-6 flex items-center justify-center h-64">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
    </div>
  );

  if (isError) return (
    <div className="p-6 flex flex-col items-center justify-center h-64 gap-3">
      <p className="text-destructive font-medium">Failed to load movements</p>
      <Button variant="outline" size="sm" onClick={() => refetch()}><RefreshCw className="h-4 w-4 mr-1" />Retry</Button>
    </div>
  );

  return (
    <div className="p-6 space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <ArrowLeftRight className="h-6 w-6" /> Stock Movements
          </h1>
          <p className="text-sm text-muted-foreground">Track all inventory movements across warehouses</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setExportOpen(true)}>
            <Download className="h-4 w-4 mr-1" /> Export
          </Button>
          <Button size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4 mr-1" /> Record Movement
          </Button>
        </div>
      </div>

      <div className="flex gap-2">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search movements..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 bg-card" />
        </div>
        <FilterDropdown label="Type" options={typeOptions} selected={typeFilter} onToggle={(v) => setTypeFilter((p) => p.includes(v) ? p.filter((s) => s !== v) : [...p, v])} icon={SlidersHorizontal} />
      </div>

      <div className="bg-card rounded-lg border shadow-card overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr><th>ID</th><th>Type</th><th>Product</th><th>Qty</th><th>From</th><th>To</th><th>Reference</th><th>Date</th><th>By</th><th>Action</th></tr>
          </thead>
          <tbody>
            {filtered.map((m: StockMovement) => (
              <tr key={m.id}>
                <td className="font-mono text-xs">MOV-{m.id}</td>
                <td><span className={`status-badge ${typeStyle[m.movementType] ?? "bg-muted text-muted-foreground"} flex items-center gap-1`}>{typeIcon[m.movementType] ?? null} {m.movementType}</span></td>
                <td>
                  <div className="font-medium">{m.productName ?? "Product #" + m.productId}</div>
                  <div className="text-xs text-muted-foreground">{m.sku ?? ""}</div>
                </td>
                <td className="font-medium">{m.quantity}</td>
                <td className="text-sm text-muted-foreground">{m.fromLocation ?? "—"}</td>
                <td className="text-sm text-muted-foreground">{m.toLocation ?? "—"}</td>
                <td className="text-xs font-mono text-muted-foreground">{m.referenceNumber || `REF-${m.id}`}</td>
                <td className="text-sm text-muted-foreground whitespace-nowrap">{new Date(m.createdAt).toLocaleString()}</td>
                <td className="text-sm">{m.performedBy ?? "—"}</td>
                <td className="text-sm">
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 px-2 text-xs font-semibold text-primary hover:text-primary/80 flex items-center gap-1"
                      onClick={() => {
                        setSelectedMovement(m);
                        setIsTrackingOpen(true);
                      }}
                    >
                      <MapPin className="h-3.5 w-3.5 text-blue-500" /> Track
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 px-2 text-xs font-semibold text-destructive hover:bg-destructive/10 flex items-center gap-1"
                      onClick={() => handleDelete(m.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={10} className="text-center text-muted-foreground py-12">No movements found</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Side sheet for Live Map Tracking */}
      <Sheet open={isTrackingOpen} onOpenChange={setIsTrackingOpen}>
        <SheetContent side="right" className="sm:max-w-2xl w-full p-6 flex flex-col h-full gap-4 overflow-y-auto">
          <SheetHeader className="pb-2 border-b">
            <SheetTitle className="text-xl font-bold flex items-center gap-2">
              <MapPin className="h-5 w-5 text-blue-500 animate-bounce" /> Live Movement Tracking
            </SheetTitle>
            <SheetDescription>
              Real-time delivery partner location for movement <span className="font-mono text-foreground font-semibold">MOV-{selectedMovement?.id}</span>
            </SheetDescription>
          </SheetHeader>

          {selectedMovement && (
            <div className="flex-1 space-y-4">
              {/* Movement Quick Info */}
              <div className="grid grid-cols-3 gap-2 p-3 bg-secondary/20 rounded-lg text-xs">
                <div>
                  <span className="text-muted-foreground block">Product</span>
                  <span className="font-semibold text-foreground truncate block">{selectedMovement.productName}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Route</span>
                  <span className="font-semibold text-foreground truncate block">{selectedMovement.fromLocation || "—"} ➔ {selectedMovement.toLocation || "—"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Reference</span>
                  <span className="font-semibold text-foreground truncate block">{selectedMovement.referenceNumber || `REF-${selectedMovement.id}`}</span>
                </div>
              </div>

              {/* Map view */}
              <TrackingMap
                movementId={selectedMovement.id}
                fromLocation={selectedMovement.fromLocation}
                toLocation={selectedMovement.toLocation}
                trackingPoints={trackingPoints}
              />

              {/* Manual Update Form */}
              <div className="border border-border/80 rounded-xl p-4 bg-card/60 backdrop-blur-sm shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b pb-2">
                  <h3 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 text-blue-500" /> Manual Location Update
                  </h3>
                  <span className="text-[10px] text-muted-foreground bg-secondary/30 px-2 py-0.5 rounded-full font-medium">Delivery Partner Controls</span>
                </div>
                
                {/* Form fields */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2">
                    <label className="text-[11px] font-medium text-muted-foreground block mb-1">Preset Location</label>
                    <select
                      className="w-full text-xs bg-background border border-input rounded-md px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-primary"
                      value=""
                      onChange={(e) => {
                        const city = e.target.value;
                        if (!city) return;
                        const coords = getCoordinates(city);
                        setManualCoords({ longitude: coords[0], latitude: coords[1] });
                      }}
                    >
                      <option value="">Select a city preset...</option>
                      <option value="Mumbai">Mumbai</option>
                      <option value="Bangalore">Bangalore</option>
                      <option value="Delhi">Delhi</option>
                      <option value="Pune">Pune</option>
                      <option value="Chennai">Chennai</option>
                      <option value="Hyderabad">Hyderabad</option>
                      <option value="Kolkata">Kolkata</option>
                    </select>
                  </div>
                  
                  <div>
                    <label className="text-[11px] font-medium text-muted-foreground block mb-1">Latitude</label>
                    <input
                      type="number"
                      step="any"
                      placeholder="e.g. 19.0760"
                      className="w-full text-xs bg-background border border-input rounded-md px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-primary"
                      value={manualCoords.latitude || ""}
                      onChange={(e) => setManualCoords(prev => ({ ...prev, latitude: parseFloat(e.target.value) || 0 }))}
                    />
                  </div>
                  
                  <div>
                    <label className="text-[11px] font-medium text-muted-foreground block mb-1">Longitude</label>
                    <input
                      type="number"
                      step="any"
                      placeholder="e.g. 72.8777"
                      className="w-full text-xs bg-background border border-input rounded-md px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-primary"
                      value={manualCoords.longitude || ""}
                      onChange={(e) => setManualCoords(prev => ({ ...prev, longitude: parseFloat(e.target.value) || 0 }))}
                    />
                  </div>

                  <div className="col-span-2">
                    <label className="text-[11px] font-medium text-muted-foreground block mb-1">Delivery Status</label>
                    <select
                      className="w-full text-xs bg-background border border-input rounded-md px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-primary"
                      value={manualStatus}
                      onChange={(e) => setManualStatus(e.target.value)}
                    >
                      <option value="DEPARTED_WAREHOUSE">Departed Warehouse</option>
                      <option value="IN_TRANSIT">In Transit</option>
                      <option value="OUT_FOR_DELIVERY">Out for Delivery</option>
                      <option value="ARRIVED">Arrived at Destination</option>
                      <option value="DELIVERED">Delivered</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t">
                  <Button
                    size="sm"
                    variant="outline"
                    type="button"
                    onClick={() => {
                      setManualCoords({ latitude: 0, longitude: 0 });
                      setManualStatus("IN_TRANSIT");
                    }}
                    className="h-8 text-xs"
                  >
                    Reset Form
                  </Button>
                  <Button
                    size="sm"
                    type="button"
                    onClick={handlePublishUpdate}
                    disabled={isPublishing || !manualCoords.latitude || !manualCoords.longitude}
                    className="h-8 text-xs flex items-center gap-1"
                  >
                    {isPublishing ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin" /> Publishing...
                      </>
                    ) : (
                      "Publish Update"
                    )}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <AddMovementDialog open={addOpen} onOpenChange={setAddOpen} />
      <ExportDialog open={exportOpen} onOpenChange={setExportOpen} title="Movements" data={filtered as unknown as Record<string, unknown>[]} />
    </div>
  );
};

export default MovementsPage;

