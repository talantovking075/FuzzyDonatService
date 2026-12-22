import { statisticsRows } from '../keyboards/admin.keyboard.js';
import { getStatistics } from '../services/statistics.service.js';
import { formatDate } from '../utils/formatDate.js';
import { formatPrice } from '../utils/formatPrice.js';
import { render } from '../utils/telegram.js';

export function registerAdminStatisticsHandlers(bot, { env }) {
  bot.action('a:s', async (ctx) => {
    const stats = await getStatistics(env.ADMIN_TELEGRAM_ID);
    await render(
      ctx,
      `📊 <b>Statistika</b>

👥 Mijozlar: <b>${stats.customers}</b>
🛒 Jami buyurtmalar: <b>${stats.total}</b>
📅 Bugungi buyurtmalar: <b>${stats.today}</b>

⏳ Kutilmoqda: <b>${stats.pending}</b>
✅ Tasdiqlangan: <b>${stats.confirmed}</b>
⚙️ Bajarilmoqda: <b>${stats.processing}</b>
🎉 Bajarilgan: <b>${stats.completed}</b>
❌ Bekor qilingan: <b>${stats.cancelled}</b>

💰 Bajarilgan buyurtmalar qiymati: <b>${formatPrice(stats.completedValue)}</b>
💳 Shundan to‘lovi tasdiqlangan: <b>${formatPrice(stats.completedPaidValue)}</b>

🕒 ${formatDate(new Date())}`,
      statisticsRows(),
    );
  });
}
