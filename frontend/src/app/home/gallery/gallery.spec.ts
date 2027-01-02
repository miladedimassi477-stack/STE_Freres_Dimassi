import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { GalleryApi, GalleryFolder, GalleryFolderDetail } from './gallery-api.service';
import { Gallery } from './gallery';

describe('Gallery', () => {
  let fixture: ComponentFixture<Gallery>;
  let api: ReturnType<typeof createApi>;

  beforeEach(async () => {
    api = createApi();
    await TestBed.configureTestingModule({
      imports: [Gallery],
      providers: [{ provide: GalleryApi, useValue: api }],
    }).compileComponents();

    fixture = TestBed.createComponent(Gallery);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('shows collections and searches by their name and description', async () => {
    api.getFolders.mockResolvedValue([
      folder(1, 'Portails', 'Fer forgé'),
      folder(2, 'Escaliers', 'Acier et bois'),
    ]);
    await remount();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelectorAll('.gallery-folder-card')).toHaveLength(2);
    expect(element.textContent).toContain('02');

    const search = element.querySelector('input[type="search"]') as HTMLInputElement;
    search.value = 'bois';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    expect(element.querySelectorAll('.gallery-folder-card')).toHaveLength(1);
    expect(element.textContent).toContain('Escaliers');
    expect(element.textContent).not.toContain('Portails');
  });

  it('opens a collection with each photo title and description', async () => {
    const detail = folderDetail(1);
    api.getFolders.mockResolvedValue([folder(1, detail.name, detail.description ?? '')]);
    api.getFolder.mockResolvedValue(detail);
    await remount();
    const dialog = (fixture.nativeElement as HTMLElement).querySelector(
      '.gallery-collection-dialog',
    ) as HTMLDialogElement;
    Object.defineProperty(dialog, 'showModal', {
      configurable: true,
      value: vi.fn(() => dialog.setAttribute('open', '')),
    });

    (fixture.nativeElement.querySelector('.gallery-cover') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(dialog.open).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Portail artisanal');
    expect(fixture.nativeElement.textContent).toContain('Finition thermolaquée');
  });

  it('opens a photo in the large viewer and closes it from the close button', async () => {
    const detail = folderDetail(1);
    api.getFolders.mockResolvedValue([folder(1, detail.name, detail.description ?? '')]);
    api.getFolder.mockResolvedValue(detail);
    await remount();
    const element = fixture.nativeElement as HTMLElement;
    const collectionDialog = element.querySelector('.gallery-collection-dialog') as HTMLDialogElement;
    const viewerDialog = element.querySelector('.gallery-viewer-dialog') as HTMLDialogElement;
    Object.defineProperty(collectionDialog, 'showModal', {
      configurable: true,
      value: vi.fn(() => collectionDialog.setAttribute('open', '')),
    });
    Object.defineProperty(viewerDialog, 'showModal', {
      configurable: true,
      value: vi.fn(() => viewerDialog.setAttribute('open', '')),
    });
    Object.defineProperty(viewerDialog, 'close', {
      configurable: true,
      value: vi.fn(() => viewerDialog.removeAttribute('open')),
    });

    (element.querySelector('.gallery-cover') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    (element.querySelector('.gallery-photo-expand') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(viewerDialog.open).toBe(true);
    expect(element.querySelector('.gallery-viewer-stage img')?.getAttribute('alt')).toBe(
      'Portail artisanal',
    );
    expect(element.querySelector('.gallery-viewer-caption')?.textContent).toContain(
      'Finition thermolaquée',
    );

    (element.querySelector('.gallery-viewer-close') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(viewerDialog.open).toBe(false);
  });

  async function remount(): Promise<void> {
    fixture.destroy();
    fixture = TestBed.createComponent(Gallery);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
});

function createApi() {
  return {
    getFolders: vi.fn(async (): Promise<GalleryFolder[]> => []),
    getFolder: vi.fn(async (_id: number): Promise<GalleryFolderDetail> => folderDetail(1)),
  };
}

function folder(id: number, name: string, description: string): GalleryFolder {
  return {
    id,
    name,
    description,
    photoCount: 0,
    coverImageUrl: null,
    updatedAt: '2026-01-01T12:00:00Z',
  };
}

function folderDetail(id: number): GalleryFolderDetail {
  return {
    ...folder(id, 'Portails contemporains', 'Des lignes élégantes en acier.'),
    photoCount: 1,
    photos: [{
      id: 10,
      title: 'Portail artisanal',
      description: 'Finition thermolaquée',
      imageUrl: '/api/gallery/photos/10/image',
      createdAt: '2026-01-01T12:00:00Z',
    }],
  };
}
