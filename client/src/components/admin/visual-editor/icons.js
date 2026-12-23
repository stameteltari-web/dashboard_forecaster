import {
  AlertTriangle, ArrowRight, BookOpen, Calendar, CheckCircle2, Clock, Cloud, CloudFog, CloudLightning, CloudRain, CloudSun, Compass, Droplets, Eye, Flame, Gauge, Home,
  Info, MapPin, Megaphone, Mountain, Phone, Plane, ShieldAlert, Ship, Star, Sun, Thermometer, TreePine, Umbrella, Users, Waves, Wind, Zap,
} from 'lucide-react';

/** Ikon yang bisa ditaruh di slide: [nama, komponen Lucide]. */
export const ICONS = [
  ['Cerah', Sun], ['Cerah berawan', CloudSun], ['Awan', Cloud], ['Hujan', CloudRain], ['Badai petir', CloudLightning], ['Kabut', CloudFog], ['Petir', Zap], ['Angin', Wind],
  ['Suhu', Thermometer], ['Kelembapan', Droplets], ['Tekanan', Gauge], ['Gelombang', Waves], ['Arah', Compass], ['Payung', Umbrella], ['Peringatan', AlertTriangle],
  ['Bahaya', ShieldAlert], ['Info', Info], ['Pengumuman', Megaphone], ['Lokasi', MapPin], ['Gunung', Mountain], ['Pohon', TreePine], ['Rumah', Home], ['Api', Flame],
  ['Kapal', Ship], ['Pesawat', Plane], ['Orang', Users], ['Telepon', Phone], ['Kalender', Calendar], ['Jam', Clock], ['Centang', CheckCircle2], ['Bintang', Star],
  ['Panah', ArrowRight], ['Lihat', Eye], ['Buku', BookOpen],
];
