import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { ShelterItem, SosReport, VolunteerItem } from '../types';

interface CommandMapProps {
  reports: SosReport[];
  shelters: ShelterItem[];
  volunteers: VolunteerItem[];
  selectedReportId?: string | null;
  onSelectReport?: (report: SosReport) => void;
}

const URGENCY_COLORS: Record<string, string> = {
  CRITICAL: '#dc2626',
  HIGH: '#d97706',
  MEDIUM: '#0284c7',
  LOW: '#475569',
};

export const CommandMap: React.FC<CommandMapProps> = ({
  reports,
  shelters,
  volunteers,
  selectedReportId,
  onSelectReport,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [16.5062, 80.648],
      zoom: 11,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const bounds: L.LatLngExpression[] = [];

    // Plot Shelters
    shelters.forEach((shelter) => {
      if (!Number.isFinite(shelter.latitude) || !Number.isFinite(shelter.longitude)) return;
      bounds.push([shelter.latitude, shelter.longitude]);
      const marker = L.circleMarker([shelter.latitude, shelter.longitude], {
        radius: 8,
        color: '#0f766e',
        fillColor: '#14b8a6',
        fillOpacity: 0.85,
        weight: 2,
      });
      marker.bindPopup(
        `<div style="font-family:sans-serif;min-width:180px;">
          <div style="font-weight:700;font-size:13px;color:#0f172a;">${escapeHtml(shelter.name)}</div>
          <div style="font-size:11px;color:#475569;margin-top:2px;">
            Shelter · ${shelter.is_simulated ? 'SIMULATED DEMO' : 'LIVE'} · ${shelter.available_beds} beds free
          </div>
          <div style="font-size:11px;color:#334155;margin-top:4px;">${escapeHtml(shelter.address)}</div>
        </div>`
      );
      marker.addTo(group);
    });

    // Plot Consented Volunteers
    volunteers.forEach((vol) => {
      if (vol.location_consent && typeof vol.current_lat === 'number' && typeof vol.current_lng === 'number') {
        bounds.push([vol.current_lat, vol.current_lng]);
        const marker = L.circleMarker([vol.current_lat, vol.current_lng], {
          radius: 7,
          color: '#1d4ed8',
          fillColor: '#3b82f6',
          fillOpacity: 0.9,
          weight: 2,
        });
        marker.bindPopup(
          `<div style="font-family:sans-serif;">
            <div style="font-weight:700;font-size:12px;">Volunteer: ${escapeHtml(vol.full_name)}</div>
            <div style="font-size:11px;color:#475569;">${escapeHtml(vol.availability_status)} · Location: ${escapeHtml(vol.location_quality)}</div>
          </div>`
        );
        marker.addTo(group);
      }
    });

    // Plot SOS Reports
    reports.forEach((rep) => {
      if (typeof rep.latitude !== 'number' || typeof rep.longitude !== 'number') return;
      bounds.push([rep.latitude, rep.longitude]);
      const urgency = rep.effective_urgency || rep.ai_urgency_level;
      const color = URGENCY_COLORS[urgency] || '#475569';
      const isSelected = rep.id === selectedReportId;

      const marker = L.circleMarker([rep.latitude, rep.longitude], {
        radius: isSelected ? 12 : 9,
        color: rep.is_simulated ? '#334155' : '#ffffff',
        dashArray: rep.is_simulated ? '3 3' : undefined,
        fillColor: color,
        fillOpacity: rep.is_simulated ? 0.72 : 0.95,
        weight: isSelected ? 3 : 2,
      });

      marker.bindPopup(
        `<div style="font-family:sans-serif;min-width:210px;">
          <div style="font-weight:700;font-size:12px;color:${color};">
            ${escapeHtml(rep.category)} · ${escapeHtml(urgency)} ${rep.is_simulated ? '(SIMULATED)' : '(LIVE)'}
          </div>
          <div style="font-size:11px;color:#475569;margin-top:2px;">
            GPS: ${escapeHtml(rep.location_quality)} · Hops: ${rep.hop_count}/${rep.max_hops}
          </div>
          <div style="font-size:12px;color:#0f172a;margin-top:4px;">${escapeHtml(rep.original_message.slice(0, 120))}</div>
        </div>`
      );
      marker.on('click', () => onSelectReport?.(rep));
      marker.addTo(group);
    });

    if (bounds.length > 0) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [36, 36], maxZoom: 13 });
    }
  }, [reports, shelters, volunteers, selectedReportId, onSelectReport]);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div ref={containerRef} className="h-[380px] w-full" />
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-red-600" />
            Critical SOS
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-600" />
            High SOS
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full border border-dashed border-slate-800 bg-slate-400" />
            Dashed border = Simulated Demo
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-teal-500" />
            Relief Shelter
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-blue-500" />
            Consented Volunteer
          </span>
        </div>
        <span className="tabular-nums text-slate-500">
          {reports.filter((r) => r.latitude === null).length} report(s) without GPS coordinates
        </span>
      </div>
    </div>
  );
};

function escapeHtml(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
