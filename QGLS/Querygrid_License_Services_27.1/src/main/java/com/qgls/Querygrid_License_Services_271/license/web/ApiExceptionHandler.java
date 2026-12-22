package com.qgls.Querygrid_License_Services_271.license.web;

import java.util.List;

import com.qgls.Querygrid_License_Services_271.license.service.LicenseServiceException;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/** RFC 9457 problem responses for the REST endpoints. */
@RestControllerAdvice(assignableTypes = { LicenseAdminApiController.class, LicenseClientController.class })
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {

	@ExceptionHandler(LicenseServiceException.class)
	ProblemDetail handleLicenseServiceException(LicenseServiceException ex) {
		return ProblemDetail.forStatusAndDetail(ex.getStatus(), ex.getMessage());
	}

	@Override
	protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex,
			HttpHeaders headers, HttpStatusCode status, WebRequest request) {
		List<String> errors = ex.getBindingResult()
			.getFieldErrors()
			.stream()
			.map((error) -> error.getField() + ": " + error.getDefaultMessage())
			.toList();
		ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, "Validation failed");
		problem.setProperty("errors", errors);
		return ResponseEntity.status(status).headers(headers).body(problem);
	}

}
