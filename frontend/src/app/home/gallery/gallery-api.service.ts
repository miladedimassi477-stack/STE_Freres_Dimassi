import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../../auth.service';

export interface GalleryPhoto {
  id: number;
  title: string;
  description: string | null;
  imageUrl: string;
  createdAt: string;
}

export interface GalleryFolder {
  id: number;
  name: string;
  description: string | null;
  photoCount: number;
  coverImageUrl: string | null;
  updatedAt: string;
}

export interface GalleryFolderDetail extends GalleryFolder {
  photos: GalleryPhoto[];
}

@Injectable({ providedIn: 'root' })
export class GalleryApi {
  private readonly http = inject(HttpClient);

  getFolders(): Promise<GalleryFolder[]> {
    return firstValueFrom(this.http.get<GalleryFolder[]>(`${API_BASE_URL}/gallery`));
  }

  getFolder(id: number): Promise<GalleryFolderDetail> {
    return firstValueFrom(this.http.get<GalleryFolderDetail>(`${API_BASE_URL}/gallery/${id}`));
  }

  createFolder(data: { name: string; description: string }): Promise<GalleryFolderDetail> {
    return firstValueFrom(this.http.post<GalleryFolderDetail>(`${API_BASE_URL}/gallery`, data));
  }

  updateFolder(
    id: number,
    data: { name: string; description: string },
  ): Promise<GalleryFolderDetail> {
    return firstValueFrom(this.http.put<GalleryFolderDetail>(`${API_BASE_URL}/gallery/${id}`, data));
  }

  deleteFolder(id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${API_BASE_URL}/gallery/${id}`));
  }

  addPhoto(
    folderId: number,
    data: { title: string; description: string; image: File },
  ): Promise<GalleryPhoto> {
    const form = new FormData();
    form.set('title', data.title);
    if (data.description) form.set('description', data.description);
    form.set('image', data.image);
    return firstValueFrom(
      this.http.post<GalleryPhoto>(`${API_BASE_URL}/gallery/${folderId}/photos`, form),
    );
  }

  updatePhoto(
    id: number,
    data: { title: string; description: string },
  ): Promise<GalleryPhoto> {
    return firstValueFrom(this.http.put<GalleryPhoto>(`${API_BASE_URL}/gallery/photos/${id}`, data));
  }

  deletePhoto(id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${API_BASE_URL}/gallery/photos/${id}`));
  }
}
