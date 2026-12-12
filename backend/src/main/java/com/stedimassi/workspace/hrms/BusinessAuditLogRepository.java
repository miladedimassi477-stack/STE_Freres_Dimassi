package com.stedimassi.workspace.hrms;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface BusinessAuditLogRepository extends JpaRepository<BusinessAuditLog, Long> {
    List<BusinessAuditLog> findAllByEntityTypeAndEntityIdOrderByOccurredAtAscIdAsc(
            String entityType,
            Long entityId
    );
}
