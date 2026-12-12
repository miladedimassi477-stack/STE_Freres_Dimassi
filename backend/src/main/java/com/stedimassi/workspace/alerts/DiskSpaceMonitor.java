package com.stedimassi.workspace.alerts;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class DiskSpaceMonitor {
    private static final Logger logger = LoggerFactory.getLogger(DiskSpaceMonitor.class);

    private final SystemAlertService alerts;
    private final Path monitoredPath;
    private final double minimumFreePercent;

    public DiskSpaceMonitor(
            SystemAlertService alerts,
            @Value("${app.alerts.disk-path:/}") String diskPath,
            @Value("${app.alerts.disk-min-free-percent:10}") double minimumFreePercent
    ) {
        this.alerts = alerts;
        this.monitoredPath = Path.of(diskPath);
        this.minimumFreePercent = minimumFreePercent;
    }

    @Scheduled(
            fixedDelayString = "${app.alerts.disk-check-interval-ms:3600000}",
            initialDelayString = "${app.alerts.disk-check-initial-delay-ms:60000}"
    )
    public void checkFreeSpace() {
        if (!Files.exists(monitoredPath)) {
            logger.error("Configured disk monitoring path does not exist: {}", monitoredPath);
            return;
        }

        try {
            var fileStore = Files.getFileStore(monitoredPath);
            long totalBytes = fileStore.getTotalSpace();
            long freeBytes = fileStore.getUsableSpace();
            if (totalBytes <= 0) {
                logger.error("Disk monitoring path has no measurable capacity: {}", monitoredPath);
                return;
            }
            double freePercent = freeBytes * 100.0 / totalBytes;
            if (freePercent < minimumFreePercent) {
                alerts.lowDiskSpace(monitoredPath.toString(), freePercent, freeBytes, totalBytes);
            }
        } catch (IOException exception) {
            logger.error("Could not inspect disk space for {}.", monitoredPath, exception);
        }
    }
}
