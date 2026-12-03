import { EditorialOverride } from '../types/openapi';

export const EDITORIAL_OVERRIDES: Record<string, EditorialOverride> = {
  'GET /v1/patients/{pid}': {
    sections: [
      {
        title: 'Live Lookup vs. Synced Patient Record',
        body: 'Returns a single patient profile using either their internal identifier or medical record number. Depending on what the connected medical system supports, the record comes either from a live lookup or from the recently synced local copy.',
        bullets: [
          {
            label: 'Supported EMRs',
            detail: 'Works with eClinicalWorks, Meditab IMS, and Nextech Practice+.',
          },
          {
            label: 'Fresh patient lookup',
            detail: 'You can request a fresh copy to bypass the local cache whenever the connected clinic system supports live reads.',
          },
        ],
      },
    ],
  },
  'GET /v1/patients': {
    sections: [
      {
        title: 'Search Sources and Optional Clinical Lists',
        body: 'Searches clinic patient records using flexible demographic criteria and adapts the response based on where the data was loaded from. You can also include cached clinical summaries alongside each patient.',
        bullets: [
          {
            label: 'Optional chart expansions',
            detail: 'Include `medications` or `pharmacies` when you want each returned patient record to include their saved clinical lists.',
          },
          {
            label: 'Cached chart updates',
            detail: 'Chart list updates are stored in the local cache and appear automatically on subsequent patient lookups.',
          },
        ],
      },
    ],
  },
  'GET /v1/availability': {
    sections: [
      {
        title: 'Scheduling Methods and EMR Slot Formats',
        body: 'Calculates open booking windows across your chosen date range using `gaps`, `slots`, `equal_slots`, or `block_grid`. The returned slot structure automatically matches the clinic medical record system.',
        bullets: [
          {
            label: 'eClinicalWorks and Meditab IMS',
            detail: 'Builds open times from synced provider working hours, existing clinic appointments, and scheduled time blocks.',
          },
          {
            label: 'Nextech Practice+',
            detail: 'Returns web-booking time slots directly and requires an appointment type to match live bookable openings.',
          },
        ],
        relatedLinks: [
          {
            label: 'Sync eClinicalWorks Availability',
            method: 'POST',
            path: '/v1/availability/fetch',
            note: 'Refresh cached provider schedules before searching for open booking windows.',
          },
        ],
      },
    ],
  },
  'POST /v1/appointments': {
    sections: [
      {
        title: 'EMR Request Formats and Background Booking',
        body: 'Submitting a new appointment queues a background booking task so your application never waits on a slow clinic system. Pick an EMR from the top selector to view only the fields required for that platform.',
        bullets: [
          {
            label: 'Supported EMR formats',
            detail: 'Supports tailored request formats for eClinicalWorks, Meditab IMS, and Nextech Practice+.',
          },
          {
            label: 'Safe retries',
            detail: 'Provide a unique retry key so repeated requests never create duplicate appointments for the same patient.',
          },
          {
            label: 'Meditab write protection',
            detail: 'Booking on a Meditab IMS account is blocked until write access is enabled for that clinic.',
          },
        ],
        relatedLinks: [
          {
            label: 'Check Background Task Status',
            method: 'GET',
            path: '/v1/jobs/{job_id}',
            note: 'Track progress and retrieve the final appointment details once booking finishes.',
          },
          {
            label: 'Combined Patient and Appointment Booking',
            method: 'POST',
            path: '/v1/bookings',
            note: 'Create a new patient and book their visit in one step for Meditab IMS and Nextech Practice+.',
          },
        ],
      },
    ],
  },
  'PATCH /v1/appointments/{appt_id}': {
    sections: [
      {
        title: 'Update and Cancellation Support by EMR',
        body: 'Queues a background request to modify or cancel an existing appointment. Available actions depend on what the connected medical record system permits.',
        bullets: [
          {
            label: 'Nextech Practice+ cancellation only',
            detail: 'Nextech Practice+ supports cancelling appointments through this endpoint, while rescheduling or editing visit fields is not supported.',
          },
          {
            label: 'Meditab write protection',
            detail: 'Changes on Meditab IMS accounts are declined until write access is enabled for the clinic.',
          },
        ],
        relatedLinks: [
          {
            label: 'Check Background Task Status',
            method: 'GET',
            path: '/v1/jobs/{job_id}',
            note: 'Verify whether the appointment update or cancellation completed successfully.',
          },
        ],
      },
    ],
  },
  'POST /v1/bookings': {
    sections: [
      {
        title: 'Combined Booking Availability',
        body: 'Books a visit and creates or matches the patient record in one step for **Meditab IMS** and **Nextech Practice+**. For eClinicalWorks accounts, create the patient first and then schedule the appointment separately.',
        bullets: [
          {
            label: 'Meditab write protection',
            detail: 'Meditab IMS bookings require write access to be enabled on the clinic account beforehand.',
          },
        ],
        relatedLinks: [
          {
            label: 'Create an Appointment',
            method: 'POST',
            path: '/v1/appointments',
            note: 'Schedule an appointment for an existing patient across eClinicalWorks, Meditab IMS, and Nextech Practice+.',
          },
        ],
      },
    ],
  },
  'GET /v1/jobs/{job_id}': {
    sections: [
      {
        title: 'Background Task Status and Results',
        body: 'Reports the current progress of a queued request—such as `queued`, `running`, `succeeded`, or `failed`—along with the completed outcome once finished.',
        bullets: [
          {
            label: 'Action-specific outcome',
            detail: 'The completed result automatically reflects the original action, such as a newly booked appointment or refreshed schedule.',
          },
          {
            label: 'Unsupported eClinicalWorks actions',
            detail: 'Some write actions like billing codes, clinical notes, payments, vitals, tasks, orders, and claims accept the request initially and then finish as not implemented on eClinicalWorks.',
          },
        ],
      },
    ],
  },
};

export function getEditorialOverride(method: string, path: string): EditorialOverride | undefined {
  return EDITORIAL_OVERRIDES[`${method.toUpperCase()} ${path}`];
}
