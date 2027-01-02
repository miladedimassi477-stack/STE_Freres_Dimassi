import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { GalleryApi, GalleryFolder, GalleryFolderDetail, GalleryPhoto } from './gallery-api.service';

interface FolderDraft {
  name: string;
  description: string;
}

interface PhotoDraft {
  title: string;
  description: string;
}

@Component({
  selector: 'app-gallery',
  styleUrl: './gallery.css',
  templateUrl: './gallery.html',
})
export class Gallery implements OnInit, OnDestroy {
  private readonly api = inject(GalleryApi);
  @ViewChild('folderDialog') private folderDialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('collectionDialog') private collectionDialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('photoViewerDialog') private photoViewerDialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('photoDialog') private photoDialog?: ElementRef<HTMLDialogElement>;

  protected readonly loading = signal(true);
  protected readonly submitting = signal(false);
  protected readonly loadError = signal('');
  protected readonly actionError = signal('');
  protected readonly query = signal('');
  protected readonly folders = signal<GalleryFolder[]>([]);
  protected readonly selectedFolder = signal<GalleryFolderDetail | null>(null);
  protected readonly selectedPhoto = signal<GalleryPhoto | null>(null);
  protected readonly viewedPhoto = signal<GalleryPhoto | null>(null);
  protected readonly editingFolder = signal(false);
  protected readonly editingPhoto = signal(false);
  protected readonly folderFormOpen = signal(false);
  protected readonly photoFormOpen = signal(false);
  protected readonly folderDraft = signal<FolderDraft>({ name: '', description: '' });
  protected readonly photoDraft = signal<PhotoDraft>({ title: '', description: '' });
  protected readonly selectedImage = signal<File | null>(null);
  protected readonly imagePreview = signal('');
  protected readonly filteredFolders = computed(() => {
    const query = this.query().trim().toLocaleLowerCase();
    if (!query) return this.folders();
    return this.folders().filter((folder) =>
      `${folder.name} ${folder.description ?? ''}`.toLocaleLowerCase().includes(query),
    );
  });
  protected readonly totalPhotos = computed(() =>
    this.folders().reduce((total, folder) => total + folder.photoCount, 0),
  );

  ngOnInit(): void {
    void this.load();
  }

  ngOnDestroy(): void {
    this.clearPreview();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set('');
    try {
      this.folders.set(await this.api.getFolders());
    } catch (error: unknown) {
      this.loadError.set(error instanceof HttpErrorResponse
        ? `Le catalogue n’a pas pu être chargé (HTTP ${error.status}).`
        : 'Une erreur inattendue a empêché le chargement du catalogue.');
    } finally {
      this.loading.set(false);
    }
  }

  protected updateQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected openCreateFolder(): void {
    this.editingFolder.set(false);
    this.folderDraft.set({ name: '', description: '' });
    this.actionError.set('');
    this.folderDialog?.nativeElement.showModal();
    this.folderFormOpen.set(true);
  }

  protected openEditFolder(): void {
    const folder = this.selectedFolder();
    if (!folder) return;
    this.editingFolder.set(true);
    this.folderDraft.set({ name: folder.name, description: folder.description ?? '' });
    this.actionError.set('');
    this.folderDialog?.nativeElement.showModal();
    this.folderFormOpen.set(true);
  }

  protected closeFolderDialog(): void {
    if (!this.submitting() && this.folderDialog?.nativeElement.open) {
      this.folderDialog.nativeElement.close();
    }
  }

  protected onFolderDialogClosed(): void {
    this.folderFormOpen.set(false);
  }

  protected preventCloseWhileSubmitting(event: Event): void {
    if (this.submitting()) event.preventDefault();
  }

  protected updateFolderDraft(field: keyof FolderDraft, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.folderDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected async saveFolder(event: Event): Promise<void> {
    event.preventDefault();
    const draft = this.folderDraft();
    if (!draft.name.trim()) {
      this.actionError.set('Donnez un nom à cette collection.');
      return;
    }
    this.submitting.set(true);
    this.actionError.set('');
    try {
      const saved = this.editingFolder()
        ? await this.api.updateFolder(this.selectedFolder()!.id, draft)
        : await this.api.createFolder(draft);
      this.folderDialog?.nativeElement.close();
      if (this.editingFolder()) {
        this.selectedFolder.set(saved);
        await this.load();
      } else {
        await this.load();
        await this.openFolder(saved.id);
      }
    } catch (error: unknown) {
      this.actionError.set(this.errorMessage(error, 'La collection n’a pas pu être enregistrée.'));
    } finally {
      this.submitting.set(false);
    }
  }

  protected async openFolder(id: number): Promise<void> {
    this.actionError.set('');
    try {
      this.selectedFolder.set(await this.api.getFolder(id));
      this.collectionDialog?.nativeElement.showModal();
    } catch (error: unknown) {
      this.actionError.set(this.errorMessage(error, 'Cette collection n’a pas pu être ouverte.'));
    }
  }

  protected closeCollection(): void {
    if (this.collectionDialog?.nativeElement.open) this.collectionDialog.nativeElement.close();
    this.selectedPhoto.set(null);
  }

  protected openPhotoViewer(photo: GalleryPhoto): void {
    this.viewedPhoto.set(photo);
    this.photoViewerDialog?.nativeElement.showModal();
  }

  protected closePhotoViewer(): void {
    if (this.photoViewerDialog?.nativeElement.open) this.photoViewerDialog.nativeElement.close();
    this.viewedPhoto.set(null);
  }

  protected onPhotoViewerClosed(): void {
    this.viewedPhoto.set(null);
  }

  protected closeOnBackdrop(event: MouseEvent, dialog: HTMLDialogElement): void {
    if (event.target === dialog) dialog.close();
  }

  protected openCreatePhoto(): void {
    this.editingPhoto.set(false);
    this.selectedPhoto.set(null);
    this.photoDraft.set({ title: '', description: '' });
    this.clearPreview();
    this.actionError.set('');
    this.photoDialog?.nativeElement.showModal();
    this.photoFormOpen.set(true);
  }

  protected openEditPhoto(photo: GalleryPhoto): void {
    this.editingPhoto.set(true);
    this.selectedPhoto.set(photo);
    this.photoDraft.set({ title: photo.title, description: photo.description ?? '' });
    this.clearPreview();
    this.actionError.set('');
    this.photoDialog?.nativeElement.showModal();
    this.photoFormOpen.set(true);
  }

  protected closePhotoDialog(): void {
    if (this.submitting() || !this.photoDialog?.nativeElement.open) return;
    this.photoDialog.nativeElement.close();
    this.clearPreview();
  }

  protected onPhotoDialogClosed(): void {
    this.photoFormOpen.set(false);
    this.clearPreview();
  }

  protected updatePhotoDraft(field: keyof PhotoDraft, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.photoDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected chooseImage(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.actionError.set('');
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      this.actionError.set('Choisissez une image JPG ou PNG.');
      input.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      this.actionError.set('L’image ne doit pas dépasser 10 Mo.');
      input.value = '';
      return;
    }
    this.clearPreview();
    this.selectedImage.set(file);
    this.imagePreview.set(URL.createObjectURL(file));
    if (!this.photoDraft().title.trim()) {
      this.photoDraft.update((draft) => ({
        ...draft,
        title: file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
      }));
    }
  }

  protected async savePhoto(event: Event): Promise<void> {
    event.preventDefault();
    const draft = this.photoDraft();
    const selectedPhoto = this.selectedPhoto();
    if (!draft.title.trim()) {
      this.actionError.set('Donnez un titre à cette photo.');
      return;
    }
    if (!this.editingPhoto() && !this.selectedImage()) {
      this.actionError.set('Choisissez une photo de produit.');
      return;
    }
    const folderId = this.selectedFolder()?.id;
    if (!folderId) return;
    this.submitting.set(true);
    this.actionError.set('');
    try {
      if (this.editingPhoto() && selectedPhoto) {
        await this.api.updatePhoto(selectedPhoto.id, draft);
      } else {
        await this.api.addPhoto(folderId, { ...draft, image: this.selectedImage()! });
      }
      await this.refreshSelectedFolder(folderId);
      this.photoDialog?.nativeElement.close();
      this.clearPreview();
    } catch (error: unknown) {
      this.actionError.set(this.errorMessage(error, 'La photo n’a pas pu être enregistrée.'));
    } finally {
      this.submitting.set(false);
    }
  }

  protected async deletePhoto(photo: GalleryPhoto): Promise<void> {
    if (!window.confirm(`Supprimer « ${photo.title} » de cette collection ?`)) return;
    this.actionError.set('');
    try {
      await this.api.deletePhoto(photo.id);
      const folderId = this.selectedFolder()?.id;
      if (folderId) await this.refreshSelectedFolder(folderId);
    } catch (error: unknown) {
      this.actionError.set(this.errorMessage(error, 'La photo n’a pas pu être supprimée.'));
    }
  }

  protected async deleteFolder(): Promise<void> {
    const folder = this.selectedFolder();
    if (!folder || !window.confirm(`Supprimer la collection « ${folder.name} » et toutes ses photos ?`)) {
      return;
    }
    this.actionError.set('');
    try {
      await this.api.deleteFolder(folder.id);
      this.closeCollection();
      this.selectedFolder.set(null);
      await this.load();
    } catch (error: unknown) {
      this.actionError.set(this.errorMessage(error, 'La collection n’a pas pu être supprimée.'));
    }
  }

  protected photoUrl(photo: GalleryPhoto): string {
    return `${photo.imageUrl}?v=${encodeURIComponent(photo.createdAt)}`;
  }

  protected folderCoverUrl(folder: GalleryFolder): string | null {
    return folder.coverImageUrl;
  }

  protected formatDate(date: string): string {
    return new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    })
      .format(new Date(date));
  }

  private async refreshSelectedFolder(id: number): Promise<void> {
    const folder = await this.api.getFolder(id);
    this.selectedFolder.set(folder);
    await this.load();
  }

  private errorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse && error.status) {
      return `${fallback} (HTTP ${error.status}).`;
    }
    return fallback;
  }

  private clearPreview(): void {
    const preview = this.imagePreview();
    if (preview) URL.revokeObjectURL(preview);
    this.imagePreview.set('');
    this.selectedImage.set(null);
  }
}
