import { NextRequest, NextResponse } from 'next/server';
import Groq from 'groq-sdk';

let groq: Groq | null = null;
function getGroq() {
  if (!groq) groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
  return groq;
}

export const maxDuration = 30;

const SYSTEM = `You are a Malaysian supermarket receipt parser.
Respond with ONE raw JSON object only. No markdown. No explanation. No code fences.`;

const PROMPT = `
Look at this receipt image carefully and extract every single item.

=== MALAYSIAN RECEIPT FORMAT ===
Each purchased item appears as:
  Line 1: ITEM NAME         (text, sometimes ends with 称 or 秤 = sold by weight)
  Line 2: ITEM_CODE  [PRICE_INFO]  LINE_TOTAL

ITEM_CODE = a sequence of 6–13 digits (barcode / PLU code).

--- Price formats on the code line ---

Regular item (qty 1):
  "9556041001234   5.90"
  → qty="1", unit="pcs", unit_price="5.90", total_price="5.90"

Multiple units:
  "9556043012345   2.30  x3   6.90"
  → qty="3", unit="pcs", unit_price="2.30", total_price="6.90"

Weighed item (PRICE * WEIGHT = TOTAL):
  "4902140025678   7.90*0.642   5.07"   → qty="0.642", unit="kg", unit_price="7.90", total_price="5.07"
  "0019203842321   4.50*1       4.50"   → qty="1",     unit="kg", unit_price="4.50", total_price="4.50"

Weighed item, no breakdown shown (just a final price):
  "0019203842322   3.80"
  → qty="1", unit="kg", unit_price=null, total_price="3.80"

=== RULES ===
1. Find EVERY item code line. Pair each with the item name directly above it. Zero skips.
2. For weighed items: verify unit_price × quantity = total_price (fix if off by ≤ 0.02).
3. Sum all total_price values and compare to the printed grand total.
   If they differ: find the wrong item price(s) and fix them. Grand total = source of truth.
4. Do NOT include in items: GST, SST, service charge, rounding, subtotals, discounts.
5. Classify the whole receipt into ONE category based on the merchant and items purchased:
   Grocery, Food & Dining, Entertainment, Transportation, Health & Beauty,
   Household, Electronics, Clothing, Others.

=== JSON FORMAT ===
{
  "merchant_name": "<name or null>",
  "date": "<YYYY-MM-DD or null>",
  "total_amount": "<grand total decimal string or null>",
  "currency": "<3-letter ISO code, usually MYR>",
  "category": "<Grocery | Food & Dining | Entertainment | Transportation | Health & Beauty | Household | Electronics | Clothing | Others>",
  "items": [
    {
      "name": "<item description>",
      "code": "<item code digits, or empty string>",
      "quantity": "<numeric string>",
      "unit": "<kg / pcs / pack / box / g / ml / L — or null>",
      "unit_price": "<price per unit decimal string, or null>",
      "total_price": "<line total decimal string>"
    }
  ]
}
`;

function reconcile(data: {
  total_amount: string | null;
  category?: string;
  items: Array<Record<string, string>>;
}) {
  data.items = data.items.map(item => {
    const qty = parseFloat(item.quantity);
    const up  = parseFloat(item.unit_price);
    const tp  = parseFloat(item.total_price);
    if (qty > 0 && up > 0) {
      const calc = Math.round(qty * up * 100) / 100;
      if (Math.abs(calc - tp) <= 0.02) item.total_price = calc.toFixed(2);
    }
    return item;
  });

  const itemsSum   = data.items.reduce((s, it) => s + (parseFloat(it.total_price) || 0), 0);
  const grandTotal = parseFloat(data.total_amount ?? '0') || 0;
  const diff       = Math.round((itemsSum - grandTotal) * 100) / 100;

  return {
    ...data,
    _items_sum:    itemsSum.toFixed(2),
    _totals_match: grandTotal > 0 && Math.abs(diff) < 0.02,
    _diff:         diff.toFixed(2),
  };
}

function parseResponse(raw: string) {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const match   = cleaned.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('Could not parse AI response.');
  return JSON.parse(match[0]);
}

export async function POST(req: NextRequest) {
  try {
    const { image } = await req.json() as { image?: string };
    if (!image) {
      return NextResponse.json({ error: 'Missing image data.' }, { status: 400 });
    }

    // Send image directly to vision model — no OCR step, no transcription errors
    const completion = await getGroq().chat.completions.create({
      model: 'meta-llama/llama-4-scout-17b-16e-instruct',  // current Groq vision model
      temperature: 0,
      max_tokens: 2000,
      messages: [
        { role: 'system', content: SYSTEM },
        {
          role: 'user',
          content: [
            { type: 'text',      text: PROMPT },
            { type: 'image_url', image_url: { url: image } },
          ],
        },
      ],
    });

    const raw  = completion.choices[0]?.message?.content ?? '';
    let   data = parseResponse(raw);
    if (!Array.isArray(data.items)) data.items = [];

    data = reconcile(data);
    return NextResponse.json(data);
  } catch (err: unknown) {
    console.error('Extract route error:', err);
    const message = err instanceof Error ? err.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
