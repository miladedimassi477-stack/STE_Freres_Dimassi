package com.stedimassi.workspace.isuzu;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice(basePackageClasses = IsuzuController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
class IsuzuExceptionHandler {
    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ApiError> handleInvalidRequest() {
        return ResponseEntity.badRequest().body(new ApiError("Vérifiez les informations saisies."));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ApiError> handleDuplicateRecord() {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(new ApiError("Cette référence véhicule, ce numéro de document ou ce numéro de chèque existe déjà."));
    }

    record ApiError(String message) {
    }
}
