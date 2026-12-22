import { statisticsRows } from '../keyboards/admin.keyboard.js';
import { getStatistics } from '../services/statistics.service.js';
import { formatDate } from '../utils/formatDate.js';
import { formatPrice } from '../utils/formatPrice.js';
import { render } from '../utils/telegram.js';

export function registerAdminStatisticsHandlers(bot, { env, paymentProvider }) {
  bot.action('a:s', async (ctx) => {
    const stats = await getStatistics(env.ADMIN_TELEGRAM_ID);
    const demo = paymentProvider.name === 'demo' ? '\n🧪 DEMO rejim: bu summa tasdiqlangan to‘lovlar emas.' : '';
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

💰 Bajarilgan buyurtmalar qiymati: <b>${formatPrice(stats.completedValue)}</b>${demo}

🕒 ${formatDate(new Date())}`,
      statisticsRows(),
    );
  });
}
