package org.example.tenantmvc.Repository;

import org.example.tenantmvc.Entity.SubscriptionPlanEntity;
import org.example.tenantmvc.Entity.Tenant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface SubscriptionPlanRepository extends JpaRepository<SubscriptionPlanEntity, Tenant.SubscriptionTier> {
}
