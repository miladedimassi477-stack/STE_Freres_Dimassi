package com.stedimassi.workspace.purchases;

import java.io.IOException;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class PurchaseImageCleanup {
    private static final Logger LOGGER = LoggerFactory.getLogger(PurchaseImageCleanup.class);

    private final PurchaseImageStorage images;

    public PurchaseImageCleanup(PurchaseImageStorage images) {
        this.images = images;
    }

    @TransactionalEventListener
    public void deleteAfterCommit(PurchaseService.DeletePurchaseImage event) {
        try {
            images.delete(event.key());
        } catch (IOException error) {
            LOGGER.error("Could not remove stored purchase image {}", event.key(), error);
        }
    }
}
