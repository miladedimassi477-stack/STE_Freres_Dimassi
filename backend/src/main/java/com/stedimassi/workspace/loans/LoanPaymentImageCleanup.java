package com.stedimassi.workspace.loans;

import java.io.IOException;

import com.stedimassi.workspace.files.WorkspaceImageStorage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class LoanPaymentImageCleanup {
    private static final Logger LOGGER = LoggerFactory.getLogger(LoanPaymentImageCleanup.class);

    private final WorkspaceImageStorage images;

    public LoanPaymentImageCleanup(WorkspaceImageStorage images) {
        this.images = images;
    }

    @TransactionalEventListener
    public void deleteAfterCommit(LoanService.DeleteLoanPaymentImage event) {
        try {
            images.delete(event.key());
        } catch (IOException error) {
            LOGGER.error("Could not remove stored loan payment image {}", event.key(), error);
        }
    }
}
