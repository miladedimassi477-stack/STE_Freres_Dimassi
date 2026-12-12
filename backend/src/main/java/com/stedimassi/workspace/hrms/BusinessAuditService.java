package com.stedimassi.workspace.hrms;

import static com.stedimassi.workspace.hrms.HrmsDtos.AuditResponse;

import java.util.List;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stedimassi.workspace.user.AppUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BusinessAuditService {
    private final BusinessAuditLogRepository auditLog;
    private final ObjectMapper objectMapper;

    public BusinessAuditService(BusinessAuditLogRepository auditLog, ObjectMapper objectMapper) {
        this.auditLog = auditLog;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public void record(
            String entityType,
            Long entityId,
            String action,
            AppUser actor,
            Object before,
            Object after
    ) {
        auditLog.save(new BusinessAuditLog(
                entityType,
                entityId,
                action,
                actor,
                serialize(before),
                serialize(after)
        ));
    }

    @Transactional(readOnly = true)
    public List<AuditResponse> getHistory(String entityType, Long entityId) {
        return auditLog.findAllByEntityTypeAndEntityIdOrderByOccurredAtAscIdAsc(entityType, entityId)
                .stream()
                .map(entry -> new AuditResponse(
                        entry.getId(),
                        entry.getEntityType(),
                        entry.getEntityId(),
                        entry.getAction(),
                        entry.getActor().getDisplayName(),
                        entry.getActor().getEmail(),
                        entry.getOccurredAt(),
                        entry.getBeforeData(),
                        entry.getAfterData()
                ))
                .toList();
    }

    private String serialize(Object value) {
        if (value == null) return null;
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Could not serialize an audit snapshot.", exception);
        }
    }
}
