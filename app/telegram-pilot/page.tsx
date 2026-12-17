import Link from 'next/link';
import {ArrowLeft,ArrowUpRight,Check,Clock3,ShieldCheck,Send} from 'lucide-react';
export default function TelegramPilot(){return <main className="pilot-page">
 <Link className="text-link" href="/"><ArrowLeft size={17}/> В кабинет CRM</Link>
 <div className="pilot-hero"><div className="brand-mark">P1</div><span className="eyebrow">CONTROL · ПОДКЛЮЧЕНИЕ TELEGRAM</span><h1>Один вход для команды.</h1><p>Заказы, задачи и контроль исполнения — из служебного бота «Производство №1».</p></div>
 <section className="panel"><div className="panel-head"><div><h2>Первый запуск</h2><p>Состояние на 22 октября 2026</p></div><span className="demo-pill">ПОДГОТОВКА</span></div>
 <div className="pilot-item"><Check/><div><h3>Бот зарегистрирован</h3><p>@example_invalid_bot · отдельный служебный адрес CRM.</p></div></div>
 <div className="pilot-item"><Check/><div><h3>Закрытый кабинет готов к проверке</h3><p>Шесть ролей, путь заказа и серверное разграничение финансов. Данные вымышлены, вход через ChatGPT.</p></div></div>
 <div className="pilot-item"><Check/><div><h3>Обработчик команд подготовлен</h3><p>Проверка аккаунта руководителя, защита от повторных обновлений и очередь ответов. Код проверен локальными тестами.</p></div></div>
 <div className="pilot-item pending"><Clock3/><div><h3>Постоянная работа ещё не запущена</h3><p>Нужно подключить обработчик к существующему серверу. Команды и автоматические уведомления пока не работают постоянно.</p></div></div>
 <div className="pilot-item pending"><ShieldCheck/><div><h3>Доступ сотрудников ещё не открыт</h3><p>Каждого сотрудника подключим по подтверждённому Telegram ID и назначенной вами роли. Переключатель ролей в прототипе предназначен только для проверки владельцем.</p></div></div>
 <div className="pilot-links"><Link className="primary" href="/">Проверить кабинет <ArrowUpRight size={17}/></Link><Link className="secondary" href="https://t.me/example_invalid_bot"><Send size={17}/> Открыть бота</Link></div></section>
 <footer><span>P1 CONTROL · Производство №1</span><span>Пн–Сб · 09:00–18:00 МСК</span></footer>
 </main>}
