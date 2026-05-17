package com.app.alertsvc.services;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

@Service
@Slf4j
public class EmailService {

    /**
     * Simulates sending an email to a customer with an invoice PDF attached.
     * In a production environment, this would use JavaMailSender and download the PDF from the URL.
     */
    public void sendInvoiceEmail(String tenantId, String invoiceId, String invoiceNumber, String pdfUrl) {
        log.info("================ EMAIL DISPATCH ===================");
        log.info("To: Customer (via Tenant {})", tenantId);
        log.info("Subject: Your Invoice {} is Ready", invoiceNumber);
        log.info("Body: Please find your invoice attached or download it from the following link: {}", pdfUrl);
        log.info("Attachment: [Invoice_{}.pdf] (Fetched from {})", invoiceNumber, pdfUrl);
        log.info("===================================================");
    }
}
