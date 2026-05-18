package org.example.billingpayment.Service;

import com.lowagie.text.*;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import org.example.billingpayment.Model.Invoice;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.format.DateTimeFormatter;

@Service
public class InvoicePdfGenerator {

    public byte[] generatePdf(Invoice invoice) throws DocumentException, IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();

        Document document = new Document(PageSize.A4);
        PdfWriter.getInstance(document, out);

        document.open();

        // Fonts
        Font titleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 24);
        Font subTitleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 14);
        Font textFont = FontFactory.getFont(FontFactory.HELVETICA, 12);
        Font boldFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 12);

        // Header Table
        PdfPTable headerTable = new PdfPTable(2);
        headerTable.setWidthPercentage(100);
        headerTable.setWidths(new int[]{1, 1});

        // Left Side: Brand & Company Info
        PdfPCell leftCell = new PdfPCell();
        leftCell.setBorder(Rectangle.NO_BORDER);
        leftCell.addElement(new Paragraph("INVOICE", titleFont));
        
        String company = invoice.getCompanyName() != null ? invoice.getCompanyName() : "CloudSpan / InventoryOS";
        leftCell.addElement(new Paragraph(company, subTitleFont));
        
        if (invoice.getLogoUrl() != null && !invoice.getLogoUrl().isEmpty()) {
            try {
                Image logo = Image.getInstance(invoice.getLogoUrl());
                logo.scaleToFit(100, 50);
                leftCell.addElement(logo);
            } catch (Exception e) {
                leftCell.addElement(new Paragraph("Logo URL: " + invoice.getLogoUrl(), textFont));
            }
        }
        
        leftCell.addElement(new Paragraph("Tenant ID: " + invoice.getTenantId(), textFont));
        headerTable.addCell(leftCell);

        // Right Side: Invoice Info
        PdfPCell rightCell = new PdfPCell();
        rightCell.setBorder(Rectangle.NO_BORDER);
        rightCell.setHorizontalAlignment(Element.ALIGN_RIGHT);
        
        Paragraph rightContent = new Paragraph();
        rightContent.setAlignment(Element.ALIGN_RIGHT);
        rightContent.add(new Chunk("Invoice #: ", boldFont));
        rightContent.add(new Chunk(invoice.getInvoiceNumber() + "\n", textFont));
        
        rightContent.add(new Chunk("Date: ", boldFont));
        rightContent.add(new Chunk((invoice.getCreatedAt() != null ? invoice.getCreatedAt().format(DateTimeFormatter.ISO_LOCAL_DATE) : "N/A") + "\n", textFont));
        
        rightContent.add(new Chunk("Due Date: ", boldFont));
        rightContent.add(new Chunk((invoice.getDueDate() != null ? invoice.getDueDate().format(DateTimeFormatter.ISO_LOCAL_DATE) : "N/A") + "\n", textFont));
        
        rightCell.addElement(rightContent);
        headerTable.addCell(rightCell);

        document.add(headerTable);
        document.add(new Paragraph(" "));
        document.add(new Paragraph(" "));

        // Customer Info
        document.add(new Paragraph("Bill To:", boldFont));
        document.add(new Paragraph("Customer ID: " + invoice.getCustomerId(), textFont));
        if (invoice.getOrderId() != null && !invoice.getOrderId().equals("STANDALONE")) {
             document.add(new Paragraph("Order ID: " + invoice.getOrderId(), textFont));
        }
        document.add(new Paragraph(" "));
        document.add(new Paragraph(" "));

        // Items Table
        PdfPTable itemsTable = new PdfPTable(4);
        itemsTable.setWidthPercentage(100);
        itemsTable.setWidths(new int[]{4, 1, 2, 2});

        // Table Header
        String[] headers = {"Description", "Qty", "Unit Price", "Total"};
        for (String header : headers) {
            PdfPCell hcell = new PdfPCell(new Phrase(header, boldFont));
            hcell.setBackgroundColor(new java.awt.Color(240, 240, 240));
            hcell.setPadding(8);
            if (!header.equals("Description")) {
                hcell.setHorizontalAlignment(Element.ALIGN_RIGHT);
            }
            itemsTable.addCell(hcell);
        }

        // Table Rows
        if (invoice.getItems() != null) {
            for (Invoice.InvoiceItem item : invoice.getItems()) {
                PdfPCell nameCell = new PdfPCell(new Phrase(item.getProductName(), textFont));
                nameCell.setPadding(8);
                itemsTable.addCell(nameCell);

                PdfPCell qtyCell = new PdfPCell(new Phrase(String.valueOf(item.getQuantity()), textFont));
                qtyCell.setHorizontalAlignment(Element.ALIGN_RIGHT);
                qtyCell.setPadding(8);
                itemsTable.addCell(qtyCell);

                PdfPCell priceCell = new PdfPCell(new Phrase(item.getUnitPrice().toString(), textFont));
                priceCell.setHorizontalAlignment(Element.ALIGN_RIGHT);
                priceCell.setPadding(8);
                itemsTable.addCell(priceCell);

                PdfPCell totalCell = new PdfPCell(new Phrase(item.getTotalPrice().toString(), textFont));
                totalCell.setHorizontalAlignment(Element.ALIGN_RIGHT);
                totalCell.setPadding(8);
                itemsTable.addCell(totalCell);
            }
        }

        document.add(itemsTable);
        document.add(new Paragraph(" "));

        // Totals Table
        PdfPTable totalsTable = new PdfPTable(2);
        totalsTable.setWidthPercentage(100);
        totalsTable.setWidths(new int[]{7, 3});

        PdfPCell emptyCell = new PdfPCell(new Phrase(""));
        emptyCell.setBorder(Rectangle.NO_BORDER);

        // Subtotal
        totalsTable.addCell(emptyCell);
        PdfPCell subtotalCell = new PdfPCell(new Phrase("Subtotal: " + invoice.getSubtotal().toString(), textFont));
        subtotalCell.setHorizontalAlignment(Element.ALIGN_RIGHT);
        subtotalCell.setBorder(Rectangle.NO_BORDER);
        subtotalCell.setPadding(4);
        totalsTable.addCell(subtotalCell);

        // Discount
        if (invoice.getDiscountAmount() != null && invoice.getDiscountAmount().signum() > 0) {
            totalsTable.addCell(emptyCell);
            PdfPCell discountCell = new PdfPCell(new Phrase("Discount: -" + invoice.getDiscountAmount().toString(), textFont));
            discountCell.setHorizontalAlignment(Element.ALIGN_RIGHT);
            discountCell.setBorder(Rectangle.NO_BORDER);
            discountCell.setPadding(4);
            totalsTable.addCell(discountCell);
        }

        // Tax
        if (invoice.getTaxAmount() != null && invoice.getTaxAmount().signum() > 0) {
            totalsTable.addCell(emptyCell);
            String taxLabel = invoice.getTaxName() != null ? invoice.getTaxName() : "Tax";
            PdfPCell taxCell = new PdfPCell(new Phrase(taxLabel + ": " + invoice.getTaxAmount().toString(), textFont));
            taxCell.setHorizontalAlignment(Element.ALIGN_RIGHT);
            taxCell.setBorder(Rectangle.NO_BORDER);
            taxCell.setPadding(4);
            totalsTable.addCell(taxCell);
        }

        // Total
        totalsTable.addCell(emptyCell);
        PdfPCell grandTotalCell = new PdfPCell(new Phrase("Total (" + invoice.getCurrency() + "): " + invoice.getTotalAmount().toString(), boldFont));
        grandTotalCell.setHorizontalAlignment(Element.ALIGN_RIGHT);
        grandTotalCell.setBorder(Rectangle.TOP);
        grandTotalCell.setPaddingTop(8);
        grandTotalCell.setPaddingBottom(8);
        totalsTable.addCell(grandTotalCell);

        document.add(totalsTable);

        // Footer
        document.add(new Paragraph(" "));
        document.add(new Paragraph(" "));
        Paragraph footer = new Paragraph("Thank you for your business!", textFont);
        footer.setAlignment(Element.ALIGN_CENTER);
        document.add(footer);

        document.close();
        return out.toByteArray();
    }
}
