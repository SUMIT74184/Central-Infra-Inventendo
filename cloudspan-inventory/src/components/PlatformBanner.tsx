import React, { useState } from "react";
import { Info, AlertTriangle, AlertOctagon, Wrench, X } from "lucide-react";
import { usePublicSettings } from "@/hooks/usePlatform";

const levelStyle = {
  info: { className: "bg-info/10 text-info border-info/20", icon: Info },
  warning: { className: "bg-warning/10 text-warning border-warning/20", icon: AlertTriangle },
  critical: { className: "bg-destructive/10 text-destructive border-destructive/20", icon: AlertOctagon },
};

/** Platform announcement and maintenance notice, configured in System Settings. */
const PlatformBanner: React.FC<{ isSuperAdmin: boolean }> = ({ isSuperAdmin }) => {
  const { data } = usePublicSettings();
  const [dismissed, setDismissed] = useState<string | null>(null);
  if (!data) return null;

  const showAnnouncement = data.announcementEnabled && data.announcementMessage && dismissed !== data.announcementMessage;
  const style = levelStyle[data.announcementLevel] ?? levelStyle.info;

  return (
    <>
      {data.maintenanceMode && (
        <div className="flex items-center gap-2 border-b border-warning/20 bg-warning/10 px-4 py-2 text-sm text-warning">
          <Wrench className="h-4 w-4 shrink-0" />
          <span>
            {isSuperAdmin
              ? "Maintenance mode is on — tenants are blocked; you still have full access."
              : data.maintenanceMessage}
          </span>
        </div>
      )}
      {showAnnouncement && (
        <div className={`flex items-center gap-2 border-b px-4 py-2 text-sm ${style.className}`}>
          <style.icon className="h-4 w-4 shrink-0" />
          <span className="flex-1">{data.announcementMessage}</span>
          <button onClick={() => setDismissed(data.announcementMessage)} aria-label="Dismiss announcement">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </>
  );
};

export default PlatformBanner;
