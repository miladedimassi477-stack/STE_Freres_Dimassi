import { Component, Input } from '@angular/core';

export interface CarrossageSafetyEquipment {
  frontRearBumpers: boolean;
  markerLights: boolean;
  rearReflectors: boolean;
  lateralProtections: boolean;
  rearLights: boolean;
  orangeSideReflectors: boolean;
}

export type CarrossageTextField = Exclude<
  keyof CarrossageDraft,
  'linkedVehicleId' | 'safetyEquipment'
>;
export type CarrossageSafetyField = keyof CarrossageSafetyEquipment;

export interface CarrossageDraft {
  linkedVehicleId: string;
  builderName: string;
  builderAddress: string;
  builderTaxId: string;
  builderPhone: string;
  authorizationReference: string;
  chassisInspectionNumber: string;
  ownerName: string;
  ownerIdentity: string;
  ownerAddress: string;
  ownerPhone: string;
  vehicleBrand: string;
  vehicleModel: string;
  registrationNumber: string;
  chassisNumber: string;
  vehicleGenre: string;
  firstRegistrationDate: string;
  grossWeightKg: string;
  wheelbaseMm: string;
  bodyMaterials: string;
  sideboardHeightMm: string;
  usefulLengthMm: string;
  usefulWidthMm: string;
  overallLengthMm: string;
  overallWidthMm: string;
  overallHeightMm: string;
  rearOverhangMm: string;
  bodyEmptyWeightKg: string;
  assemblyDate: string;
  frontAxleWeightKg: string;
  rearAxleWeightKg: string;
  payloadKg: string;
  additionalEquipment: string;
  observations: string;
  bodySerialNumber: string;
  safetyEquipment: CarrossageSafetyEquipment;
  signatureCity: string;
  signedDate: string;
  responsibleNameTitle: string;
}

export interface CarrossageFieldDefinition {
  name: CarrossageTextField;
  labelFr: string;
  labelAr: string;
  type?: 'date' | 'number' | 'text';
  multiline?: boolean;
}

export interface CarrossageSectionDefinition {
  titleFr: string;
  titleAr: string;
  rows: Array<{ left: CarrossageFieldDefinition; right: CarrossageFieldDefinition }>;
}

export interface CarrossageSafetyDefinition {
  name: CarrossageSafetyField;
  labelFr: string;
}

@Component({
  selector: 'app-carrossage-certificate',
  styleUrl: './carrossage-certificate.css',
  templateUrl: './carrossage-certificate.html',
})
export class CarrossageCertificate {
  @Input({ required: true }) draft!: CarrossageDraft;
  @Input({ required: true }) documentNumber!: string;
  @Input({ required: true }) documentDate!: string;
  @Input({ required: true }) sections!: CarrossageSectionDefinition[];
  @Input({ required: true }) safetyItems!: CarrossageSafetyDefinition[];

  protected displayField(field: CarrossageFieldDefinition): string {
    const value = this.draft[field.name];
    if (!value) return '\u00a0';
    return field.type === 'date' ? this.formatDate(value) : value;
  }

  protected formatDate(value: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return value;
    return new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
  }
}
