import type { Order, StoreSettings } from '@/types/store';
import { formatMoney } from '@/lib/shopify';

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0]!;
  for (let i = 1; i < words.length; i++) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i]!;
    }
  }
  lines.push(current);
  return lines;
}

function buildTextReceipt(order: Order, settings: StoreSettings): string {
  const lines = [
    `${settings.brandName.toUpperCase()} — ORDER RECEIPT`,
    '='.repeat(44),
    `Order Number: ${order.orderNumber}`,
    `Date: ${new Date(order.createdAt).toLocaleString()}`,
    `Payment Method: ${order.paymentMethodName}`,
    ...(order.jazzCashTid ? [`Transaction ID: ${order.jazzCashTid}`] : []),
    `Status: ${order.paymentKind !== 'cod' ? 'Pending Manual Verification' : 'Confirmed (COD)'}`,
    '',
    'DELIVERY DETAILS',
    '-'.repeat(44),
    order.customer.fullName,
    order.customer.phone,
    ...(order.customer.email ? [order.customer.email] : []),
    order.customer.address,
    `${order.customer.city}, ${order.customer.province}${order.customer.postalCode ? ` ${order.customer.postalCode}` : ''}`,
    '',
    'ITEMS',
    '-'.repeat(44),
    ...order.items.map(
      (item) =>
        `${item.title} (${item.variantTitle}) x${item.quantity} — ${formatMoney(item.price * item.quantity, order.currency)}`,
    ),
    '',
    'SUMMARY',
    '-'.repeat(44),
    `Subtotal: ${formatMoney(order.subtotal, order.currency)}`,
    `Shipping: ${order.shippingFee === 0 ? 'Free' : formatMoney(order.shippingFee, order.currency)}`,
    ...(order.codFee > 0 ? [`COD Fee: ${formatMoney(order.codFee, order.currency)}`] : []),
    `TOTAL AMOUNT: ${formatMoney(order.total, order.currency)}`,
    '',
    `Estimated Delivery: ${settings.deliveryEstimate}`,
    ...(settings.whatsapp ? [`WhatsApp Support: ${settings.whatsapp}`] : []),
    ...(settings.supportEmail ? [`Email: ${settings.supportEmail}`] : []),
  ];
  return lines.join('\n');
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Generates and downloads a branded order receipt PNG (falls back to .txt if Canvas is unavailable).
 * Uses Canvas 2D plain-text rendering so customer strings can never inject HTML/script.
 */
export async function downloadOrderReceipt(order: Order, settings: StoreSettings): Promise<void> {
  const safeOrderNum = order.orderNumber.replace(/[^a-zA-Z0-9_-]/g, '');

  if (typeof document === 'undefined') {
    return;
  }

  try {
    const scale = 2;
    const width = 760;
    const padX = 56;
    const contentW = width - padX * 2;

    // Temporary measure canvas to compute exact dynamic height
    const measureCanvas = document.createElement('canvas');
    const mCtx = measureCanvas.getContext('2d');
    if (!mCtx) {
      triggerDownload(
        new Blob([buildTextReceipt(order, settings)], { type: 'text/plain;charset=utf-8' }),
        `Mighty-Product-Receipt-${safeOrderNum}.txt`,
      );
      return;
    }

    mCtx.font = '400 18px "DM Sans", system-ui, -apple-system, sans-serif';
    const addressLines = wrapTextLines(mCtx, order.customer.address, contentW / 2 - 20);
    const itemRows = order.items.map((item) => {
      mCtx.font = '500 19px "DM Sans", system-ui, -apple-system, sans-serif';
      const titleLines = wrapTextLines(mCtx, `${item.title} (${item.variantTitle})`, contentW - 180);
      return { item, titleLines };
    });

    const itemsHeight = itemRows.reduce((sum, r) => sum + r.titleLines.length * 26 + 26, 0);
    const detailsHeight = Math.max(150, 96 + addressLines.length * 24 + 34);
    const extraFeeHeight = order.codFee > 0 ? 32 : 0;
    const tidHeight = order.jazzCashTid ? 26 : 0;
    const totalHeight = 166 + 44 + 84 + detailsHeight + 66 + itemsHeight + 178 + extraFeeHeight + tidHeight + 96;

    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = totalHeight * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      triggerDownload(
        new Blob([buildTextReceipt(order, settings)], { type: 'text/plain;charset=utf-8' }),
        `Mighty-Product-Receipt-${safeOrderNum}.txt`,
      );
      return;
    }
    ctx.scale(scale, scale);

    // Outer ivory background & border
    ctx.fillStyle = '#faf7f3';
    ctx.fillRect(0, 0, width, totalHeight);
    ctx.strokeStyle = '#d9cbbd';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, width - 36, totalHeight - 36);

    // Burgundy header band
    ctx.fillStyle = '#3b0a16';
    ctx.fillRect(18, 18, width - 36, 138);
    ctx.fillStyle = '#c89b5b';
    ctx.fillRect(18, 152, width - 36, 4);

    // Header copy
    ctx.fillStyle = '#e2be84';
    ctx.font = '600 13px "DM Sans", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('OFFICIAL ORDER RECEIPT', width / 2, 62);

    ctx.fillStyle = '#faf7f3';
    ctx.font = '600 38px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(settings.brandName, width / 2, 108);

    ctx.fillStyle = '#dcb092';
    ctx.font = '400 14px "DM Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(settings.tagline || 'Quality. Without Compromise.', width / 2, 133);

    let y = 198;

    // Order Number + Date strip
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8a6b48';
    ctx.font = '600 12px "DM Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText('ORDER NUMBER', padX, y);
    ctx.textAlign = 'right';
    ctx.fillText('ORDER DATE', width - padX, y);

    y += 28;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#3b0a16';
    ctx.font = '700 24px "DM Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(order.orderNumber, padX, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#231518';
    ctx.font = '500 16px "DM Sans", system-ui, -apple-system, sans-serif';
    const formattedDate = new Date(order.createdAt).toLocaleDateString('en-PK', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    ctx.fillText(formattedDate, width - padX, y);

    y += 28;
    ctx.strokeStyle = '#e5dbd0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(width - padX, y);
    ctx.stroke();

    // Two-column Delivery / Payment Details
    y += 34;
    const rightColX = width / 2 + 16;

    ctx.textAlign = 'left';
    ctx.fillStyle = '#8a6b48';
    ctx.font = '600 12px "DM Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText('DELIVERY DETAILS', padX, y);
    ctx.fillText('PAYMENT SUMMARY', rightColX, y);

    let ly = y + 26;
    ctx.fillStyle = '#231518';
    ctx.font = '600 17px "DM Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(order.customer.fullName, padX, ly);
    ly += 24;
    ctx.fillStyle = '#5c4c49';
    ctx.font = '400 15px "DM Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(order.customer.phone, padX, ly);
    ly += 22;
    for (const line of addressLines) {
      ctx.fillText(line, padX, ly);
      ly += 22;
    }
    ctx.fillText(
      `${order.customer.city}, ${order.customer.province}${order.customer.postalCode ? ` ${order.customer.postalCode}` : ''}`,
      padX,
      ly,
    );

    let ry = y + 26;
    ctx.fillStyle = '#231518';
    ctx.font = '600 17px "DM Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(order.paymentMethodName, rightColX, ry);
    ry += 24;
    ctx.fillStyle = '#5c4c49';
    ctx.font = '400 14px "DM Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(
      order.paymentKind !== 'cod'
        ? 'Verification: Pending Review'
        : 'Pay cash upon parcel delivery',
      rightColX,
      ry,
    );
    if (order.jazzCashTid) {
      ry += 24;
      ctx.fillStyle = '#3b0a16';
      ctx.font = '500 14px "DM Sans", system-ui, -apple-system, sans-serif';
      ctx.fillText(`TID: ${order.jazzCashTid}`, rightColX, ry);
    }
    ry += 24;
    ctx.fillStyle = '#6f5e5b';
    ctx.font = '400 13px "DM Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(`Delivery: ${settings.deliveryEstimate}`, rightColX, ry);

    y = Math.max(ly, ry) + 34;
    ctx.strokeStyle = '#e5dbd0';
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(width - padX, y);
    ctx.stroke();

    // Items table header
    y += 32;
    ctx.fillStyle = '#8a6b48';
    ctx.font = '600 12px "DM Sans", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('ORDER ITEMS', padX, y);
    ctx.textAlign = 'right';
    ctx.fillText('AMOUNT', width - padX, y);

    y += 16;
    ctx.strokeStyle = '#ede4da';
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(width - padX, y);
    ctx.stroke();

    y += 26;
    for (const row of itemRows) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#231518';
      ctx.font = '500 16px "DM Sans", system-ui, -apple-system, sans-serif';
      for (let i = 0; i < row.titleLines.length; i++) {
        ctx.fillText(row.titleLines[i]!, padX, y + i * 24);
      }
      ctx.textAlign = 'right';
      ctx.fillStyle = '#231518';
      ctx.font = '600 16px "DM Sans", system-ui, -apple-system, sans-serif';
      ctx.fillText(
        formatMoney(row.item.price * row.item.quantity, order.currency),
        width - padX,
        y,
      );
      y += row.titleLines.length * 24 + 4;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#7b6a65';
      ctx.font = '400 13px "DM Sans", system-ui, -apple-system, sans-serif';
      ctx.fillText(
        `Qty: ${row.item.quantity} × ${formatMoney(row.item.price, order.currency)}`,
        padX,
        y,
      );
      y += 26;
    }

    // Totals panel
    ctx.strokeStyle = '#e5dbd0';
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(width - padX, y);
    ctx.stroke();

    y += 30;
    const drawSummaryRow = (label: string, value: string, bold = false) => {
      ctx.textAlign = 'left';
      ctx.fillStyle = bold ? '#3b0a16' : '#5c4c49';
      ctx.font = bold
        ? '700 20px "DM Sans", system-ui, -apple-system, sans-serif'
        : '400 15px "DM Sans", system-ui, -apple-system, sans-serif';
      ctx.fillText(label, padX, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = bold ? '#3b0a16' : '#231518';
      ctx.fillText(value, width - padX, y);
      y += bold ? 36 : 28;
    };

    drawSummaryRow('Subtotal', formatMoney(order.subtotal, order.currency));
    drawSummaryRow(
      'Shipping',
      order.shippingFee === 0 ? 'Free' : formatMoney(order.shippingFee, order.currency),
    );
    if (order.codFee > 0) {
      drawSummaryRow('Cash on Delivery Fee', formatMoney(order.codFee, order.currency));
    }

    y += 6;
    ctx.fillStyle = '#f3ede5';
    ctx.fillRect(padX - 14, y - 24, contentW + 28, 52);
    ctx.strokeStyle = '#c89b5b';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(padX - 14, y - 24, contentW + 28, 52);
    y += 8;
    drawSummaryRow('Total Amount', formatMoney(order.total, order.currency), true);

    // Footer note
    ctx.textAlign = 'center';
    ctx.fillStyle = '#6f5e5b';
    ctx.font = '400 13px "DM Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText('Thank you for shopping with ' + settings.brandName + '.', width / 2, totalHeight - 58);
    if (settings.whatsapp || settings.supportEmail) {
      ctx.fillStyle = '#8a6b48';
      ctx.font = '500 12px "DM Sans", system-ui, -apple-system, sans-serif';
      const contact = [
        settings.whatsapp ? `WhatsApp: ${settings.whatsapp}` : '',
        settings.supportEmail ? settings.supportEmail : '',
      ]
        .filter(Boolean)
        .join('  •  ');
      ctx.fillText(contact, width / 2, totalHeight - 36);
    }

    await new Promise<void>((resolve) => {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            triggerDownload(blob, `Mighty-Product-Receipt-${safeOrderNum}.png`);
          } else {
            triggerDownload(
              new Blob([buildTextReceipt(order, settings)], { type: 'text/plain;charset=utf-8' }),
              `Mighty-Product-Receipt-${safeOrderNum}.txt`,
            );
          }
          resolve();
        },
        'image/png',
      );
    });
  } catch {
    triggerDownload(
      new Blob([buildTextReceipt(order, settings)], { type: 'text/plain;charset=utf-8' }),
      `Mighty-Product-Receipt-${safeOrderNum}.txt`,
    );
  }
}
