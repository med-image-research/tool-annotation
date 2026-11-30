import { connection } from 'next/server';
import { serializeFindingsToCsv } from '@/lib/csv-export';
import { getAllFindingsForExport } from '@/server/findings.service';

export async function GET() {
  await connection();
  try {
    const findings = await getAllFindingsForExport();
    const csv = serializeFindingsToCsv(findings);
    const stamp = new Date().toISOString().slice(0, 10);

    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="ViX-Ray_5400_Verified_${stamp}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('Failed to export CSV:', err);
    return Response.json({ error: 'Failed to export CSV' }, { status: 500 });
  }
}
