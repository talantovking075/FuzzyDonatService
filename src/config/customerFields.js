import { AppError } from '../utils/AppError.js';
import { t } from '../utils/i18n.js';

/**
 * What the customer has to provide so an order can be delivered.
 * Products refer to these by key (Product.requiredFields). Passwords and codes are in secretFields.js.
 */
const pattern = (regex, normalize = (value) => value) => (raw) => {
  const value = raw.trim();
  return regex.test(value) ? normalize(value) : null;
};

const SECRET_WORDS = /(parol|пароль|password|passcode|2fa|recovery|sms.?kod)/i;

export const CUSTOMER_FIELDS = Object.freeze({
  pubg_player_id: {
    label: 'Player ID',
    prompt: 'PUBG Mobile <b>Player ID</b> raqamingizni yuboring.',
    example: '5123456789',
    parse: pattern(/^\d{6,14}$/),
  },
  brawl_player_tag: {
    label: 'Player Tag',
    prompt: 'Brawl Stars <b>Player Tag</b>ingizni yuboring (profilingizda, ismingiz ostida yozilgan).',
    example: '#2PP0LYQ8',
    // Supercell tags never contain the letter O, players often type it instead of zero.
    parse: (raw) => {
      const tag = raw.trim().toUpperCase().replace(/^#/, '').replaceAll('O', '0');
      return /^[0289PYLQGRJCUV]{3,14}$/.test(tag) ? `#${tag}` : null;
    },
  },
  supercell_email: {
    label: 'Supercell ID (Gmail)',
    prompt: 'Brawl Stars akkauntingiz ulangan <b>Supercell ID email</b> (Gmail) manzilini yuboring.\n\nℹ️ Kirish kodi shu Gmail’ga keladi, admin uni kerakli paytda shu bot orqali so‘raydi. Gmail parolingiz kerak emas.',
    example: 'ism@gmail.com',
    parse: pattern(/^(?=.{6,100}$)[^\s@<>]+@[A-Za-z\d-]+(\.[A-Za-z\d-]+)*\.[A-Za-z]{2,}$/),
  },
  standoff_player_id: {
    label: 'Standoff 2 ID',
    prompt: 'Standoff 2 <b>ID</b> raqamingizni yuboring (o‘yindagi profilingizda ko‘rsatilgan).',
    example: '12345678',
    parse: pattern(/^\d{4,15}$/),
  },
  roblox_username: {
    label: 'Roblox username',
    prompt: 'Roblox <b>username</b>ingizni yuboring (display name emas).',
    example: 'Builder_2026',
    parse: pattern(/^@?(?!_)(?=[A-Za-z\d_]{3,20}$)[A-Za-z\d]+(_[A-Za-z\d]+)?$/, (value) => value.replace(/^@/, '')),
  },
  steam_account: {
    label: 'Steam akkaunt',
    prompt: 'Steam <b>login</b>ingizni yoki profil havolangizni yuboring.',
    example: 'steam_login',
    parse: pattern(/^([A-Za-z\d_]{3,64}|https:\/\/steamcommunity\.com\/(id|profiles)\/[\w-]{2,64}\/?)$/),
  },
  telegram_username: {
    label: 'Qabul qiluvchi',
    prompt: 'Qabul qiluvchining Telegram <b>username</b>ini yuboring.',
    example: '@username',
    offerOwnUsername: true,
    parse: pattern(
      /^(?:@|(?:https:\/\/)?t\.me\/)?[A-Za-z][A-Za-z\d_]{3,31}$/,
      (value) => `@${value.replace(/^(?:@|(?:https:\/\/)?t\.me\/)/, '')}`,
    ),
  },
  telegram_phone: {
    label: 'Telegram raqam',
    prompt:
      '⚠️ <b>Diqqat:</b> Stars/Premium akkauntingizga <b>kirib</b> to‘ldiriladi. Shuning uchun keyin <b>kirish kodi</b> va (akkauntingizda bo‘lsa) <b>2-bosqichli parol</b> ham so‘raladi. Faqat o‘zingizning akkauntingiz uchun davom eting.\n\nTelegram akkauntingiz <b>telefon raqamini</b> xalqaro ko‘rinishda yuboring, masalan: <code>+998901234567</code>.',
    example: '+998901234567',
    // International number; punctuation is dropped and a leading + is added.
    parse: (raw) => {
      const value = raw.trim().replace(/[\s()-]/g, '');
      return /^\+?\d{7,15}$/.test(value) ? (value.startsWith('+') ? value : `+${value}`) : null;
    },
  },
  game_id: {
    label: 'O‘yin ID',
    prompt: 'O‘yindagi <b>ID</b>ingizni yuboring.',
    example: '123456789',
    parse: pattern(/^#?[A-Za-z\d_-]{3,40}$/),
  },
  delivery_info: {
    label: 'Yetkazish ma’lumoti',
    prompt: 'Buyurtmani yetkazish uchun kerakli ma’lumotni yuboring (ID, username yoki telefon raqam).',
    example: 'ID: 123456',
    parse: (raw) => {
      const value = raw.trim().replace(/\s+/g, ' ');
      if (SECRET_WORDS.test(value)) {
        throw new AppError(t`🔒 Parol yoki maxfiy kodlarni bu yerga yozmang!`);
      }
      return value.length >= 3 && value.length <= 200 ? value : null;
    },
  },
});

export const CUSTOMER_FIELD_KEYS = Object.keys(CUSTOMER_FIELDS);

export function parseCustomerField(key, raw) {
  const field = CUSTOMER_FIELDS[key];
  if (!field) throw new AppError(t`Mahsulot sozlamasi o‘zgargan. Buyurtmani qaytadan boshlang.`);
  const value = typeof raw === 'string' ? field.parse(raw) : null;
  if (!value) throw new AppError(t`${t(field.label)} noto‘g‘ri kiritildi. Namuna: ${field.example}`);
  return value;
}
