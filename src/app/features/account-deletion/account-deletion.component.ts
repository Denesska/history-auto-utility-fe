import { Component } from '@angular/core';
import { IonContent } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'hau-account-deletion',
  standalone: true,
  imports: [IonContent, TranslocoPipe],
  templateUrl: './account-deletion.component.html',
  styleUrls: ['./account-deletion.component.scss'],
})
export class AccountDeletionComponent {
  // Business UI hidden: see environment.showBusiness
  readonly showBusiness = environment.showBusiness;
  readonly requestEmail = 'office@denhau.ro';
  readonly requestMailto = 'mailto:office@denhau.ro?subject=HAU%20account%20deletion%20request';
  readonly inAppSteps = ['step1', 'step2', 'step3'];
  readonly deletedItems = ['profile', 'vehicles', 'documents', 'history', 'trips', 'contracts', 'settings'];
  readonly keptItems = ['anonymized', 'sharedTrips', 'backups', 'logs', ...(this.showBusiness ? ['organization'] : [])];
}
