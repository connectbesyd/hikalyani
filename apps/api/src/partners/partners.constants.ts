/** The districts of Kerala, for the photographer's district and the directory filter. */
export const DISTRICTS = [
  'Thiruvananthapuram',
  'Kollam',
  'Pathanamthitta',
  'Alappuzha',
  'Kottayam',
  'Idukki',
  'Ernakulam',
  'Thrissur',
  'Palakkad',
  'Malappuram',
  'Kozhikode',
  'Wayanad',
  'Kannur',
  'Kasaragod',
] as const;

/** What a photographer offers: shown as tags and used to filter the directory. */
export const SERVICES = [
  'wedding_photography',
  'candid',
  'pre_wedding',
  'videography',
  'drone',
  'live_streaming',
  'albums',
] as const;
export type Service = (typeof SERVICES)[number];

export const MAX_PACKAGES = 6;
export const MAX_VIDEOS = 6;
export const MAX_GALLERY = 40;
