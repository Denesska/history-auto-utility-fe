import { CarDto, DocumentDto } from '@hau/autogenapi/models';
import { getCoverageChain, supersededDocumentIds } from '@hau/shared/utils/document-status.util';
import { buildDocumentDeadlineItems } from './document-deadline-items.util';

const inDays = (days: number): string => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

function doc(id: number, type: string, expiresIn: number, title: string | null = null): DocumentDto {
  return {
    id,
    car_id: 1,
    document_type: type,
    title,
    issue_date: inDays(-10),
    expiry_date: inDays(expiresIn),
    is_active: true,
  } as unknown as DocumentDto;
}

describe('OTHER documents', () => {
  const docs = [doc(1, 'OTHER', 20, 'Parking fine'), doc(2, 'OTHER', 200, 'Permit')];

  it('never form a coverage chain or supersede one another', () => {
    expect(getCoverageChain(docs, 'OTHER')).toBeNull();
    expect(supersededDocumentIds(docs).size).toBe(0);
  });

  it('give one deadline each, under the title the user typed', () => {
    const items = buildDocumentDeadlineItems({ id: 1 } as CarDto, docs, 1);

    expect(items.map(i => i.key)).toEqual(['doc:OTHER:1', 'doc:OTHER:2']);
    expect(items.map(i => i.label)).toEqual(['Parking fine', 'Permit']);
    expect(items.every(i => i.noRenew)).toBeTrue();
  });

  it('give no deadline without an expiry date', () => {
    const open = { ...doc(3, 'OTHER', 0, 'Calculations'), expiry_date: null } as unknown as DocumentDto;

    expect(buildDocumentDeadlineItems({ id: 1 } as CarDto, [open], 1)).toEqual([]);
  });
});
