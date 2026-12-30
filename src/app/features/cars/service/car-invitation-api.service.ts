import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { CarAccessRole } from '@hau/autogenapi/models/car-access-dto';
import { environment } from '../../../../environments/environment';
import { Observable } from 'rxjs';

/** The little a pending invitee may see of a car (mirrors the backend's CarInvitationDto). */
export interface CarInvitation {
  car_id: number;
  make: string;
  model: string;
  variant: string | null;
  year: number;
  license_plate: string;
  role: CarAccessRole;
  invited_by_name: string;
  photo_url: string | null;
}

@Injectable({ providedIn: 'root' })
export class CarInvitationApiService {
  private readonly http = inject(HttpClient);

  /** 404 when the current user has no pending invitation to this car. */
  getPending(carId: number): Observable<CarInvitation> {
    return this.http.get<CarInvitation>(`${environment.apiUrl}/car/${carId}/access/invitation`);
  }
}
