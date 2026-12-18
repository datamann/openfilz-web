import { provideZoneChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { ArchiveComponent } from './app/archive/archive.component';

void bootstrapApplication(ArchiveComponent, { providers: [provideZoneChangeDetection()] });
