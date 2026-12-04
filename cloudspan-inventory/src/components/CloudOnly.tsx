import React from "react";
import { Navigate } from "react-router-dom";
import { useEdition } from "@/hooks/usePlatform";

/**
 * Renders its children only on InventoryOS Cloud (billing, pricing, plans). Self-hosted installations
 * have no subscription billing, so these pages send people to `fallback` instead.
 */
const CloudOnly: React.FC<{ children: React.ReactNode; fallback?: string }> = ({ children, fallback = "/" }) => {
  const { isCloud, loaded } = useEdition();
  if (!loaded) return null;
  return isCloud ? <>{children}</> : <Navigate to={fallback} replace />;
};

export default CloudOnly;
