package org.example.tenantmvc.Repository;

import org.example.tenantmvc.Entity.PlatformSettings;
import org.example.tenantmvc.Entity.Tenant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface PlatformSettingsRepository extends JpaRepository<PlatformSettings, Long> {
}
