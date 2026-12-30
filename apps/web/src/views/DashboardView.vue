<template>
	<div class="page">
		<div class="topbar">
			<h1>{{ t('dashboard.title') }}</h1>
			<div class="topbar-actions">
				<button class="btn-ghost" @click="showTemplateModal = true">
					<Icon name="bookings" /> {{ t('schedule.title') }}
				</button>
				<button class="btn-primary" @click="showAddSlotModal = true">
					+ {{ t('dashboard.addSlot') }}
				</button>
			</div>
		</div>

		<div class="content">
			<!-- Stats -->
			<div class="stats-grid">
				<div class="stat-card">
					<div class="stat-label">{{ t('dashboard.todayBookings') }}</div>
					<div class="stat-value accent">{{ todayBookings }}</div>
				</div>
				<div class="stat-card">
					<div class="stat-label">{{ t('dashboard.pendingBookings') }}</div>
					<div class="stat-value red">{{ bookingsStore.pending.length }}</div>
				</div>
				<div class="stat-card">
					<div class="stat-label">{{ t('dashboard.freeSlots') }}</div>
					<div class="stat-value green">{{ freeSlots }}</div>
				</div>
				<div class="stat-card">
					<div class="stat-label">{{ t('dashboard.weekSlots') }}</div>
					<div class="stat-value gold">{{ weekSlots }}</div>
				</div>
			</div>

			<div class="split">
				<!-- Calendar -->
				<div class="card">
					<div class="card-header">
						<h2>{{ monthLabel }}</h2>
						<div class="cal-nav">
							<button class="nav-btn" @click="calendar.prevMonth()">‹</button>
							<button class="nav-btn today-btn" @click="calendar.goToToday()">
								{{ t('dashboard.today') }}
							</button>
							<button class="nav-btn" @click="calendar.nextMonth()">›</button>
						</div>
					</div>

					<div class="cal-grid">
						<div class="day-name" v-for="d in dayNames" :key="d">{{ d }}</div>

						<div
							v-for="cell in calendarCells"
							:key="cell.key"
							class="day-cell"
							:class="{
								'other-month': cell.otherMonth,
								today: cell.isToday,
								selected: cell.isSelected,
								'has-free': cell.status === 'free',
								'has-partial': cell.status === 'partial',
								'has-full': cell.status === 'full',
							}"
							@click="!cell.otherMonth && calendar.selectDate(cell.date)"
						>
							{{ cell.day }}
						</div>
					</div>

					<div class="legend">
						<div class="legend-item">
							<div class="legend-color green"></div>
							{{ t('dashboard.hasSlots') }}
						</div>
						<div class="legend-item">
							<div class="legend-color gold"></div>
							{{ t('dashboard.partiallyBooked') }}
						</div>
						<div class="legend-item">
							<div class="legend-color red"></div>
							{{ t('dashboard.dayFull') }}
						</div>
					</div>
				</div>

				<!-- Time Slots -->
				<div class="card slots-card">
					<div class="card-header">
						<h2>{{ t('dashboard.slots') }}</h2>
						<span class="date-label">{{ selectedDateLabel }}</span>
					</div>

					<div v-if="calendar.loading" class="loading">
						{{ t('common.loading') }}
					</div>

					<div v-else-if="!calendar.selectedDateSlots.length" class="empty">
						{{ t('dashboard.noSlotsThisDay') }}
					</div>

					<div v-else class="slots-list">
						<div
							v-for="slot in calendar.selectedDateSlots"
							:key="slot.id"
							class="slot-item"
							:class="slot.status"
						>
							<div class="slot-time">{{ formatTime(slot.startsAt) }}</div>
							<div class="slot-info">
								<span v-if="slot.status === 'free'">{{
									t('dashboard.slotStatuses.free')
								}}</span>
								<span v-else-if="slot.status === 'booked'">
									{{ slot.booking?.client?.firstName }}
									{{ slot.booking?.client?.lastName }}
								</span>
								<span v-else>{{ t('dashboard.slotStatuses.blocked') }}</span>
								<span v-if="slot.service" class="slot-service">{{
									slot.service.name
								}}</span>
							</div>
							<button
								v-if="slot.status === 'free'"
								class="slot-del"
								@click="deleteSlot(slot.id)"
								:title="t('common.delete')"
							>
								×
							</button>
						</div>
					</div>

					<button class="btn-add-slot" @click="showAddSlotModal = true">
						+ {{ t('dashboard.addSlot') }}
					</button>
				</div>
			</div>

			<!-- Pending bookings -->
			<div class="card" v-if="bookingsStore.pending.length">
				<div class="card-header">
					<h2><Icon name="dashboard" /> {{ t('dashboard.pendingConfirmation') }}</h2>
				</div>
				<div class="bookings-list">
					<div
						v-for="b in bookingsStore.pending"
						:key="b.id"
						class="booking-row"
					>
						<div class="booking-client">
							<div
								class="avatar"
								:style="{ background: avatarColor(b.client.firstName) }"
							>
								{{ initials(b.client) }}
							</div>
							<div>
								<div class="client-name">
									{{ b.client.firstName }} {{ b.client.lastName }}
								</div>
								<div class="client-handle" v-if="b.client.username">
									@{{ b.client.username }}
								</div>
							</div>
						</div>
						<div class="booking-details">
							<strong>{{ formatDate(b.slot.startsAt) }}</strong>
							{{ t('dashboard.at') }}
							{{ formatTime(b.slot.startsAt) }}
							<span v-if="b.slot.service"> — {{ b.slot.service.name }}</span>
						</div>
						<div class="booking-actions">
							<button class="btn-confirm" @click="confirmBooking(b.id)">
								<Icon name="success" /> {{ t('dashboard.confirmBooking') }}
							</button>
							<button class="btn-cancel-sm" :aria-label="t('dashboard.cancelBooking')" @click="cancelBooking(b.id)">
								<Icon name="error" />
							</button>
						</div>
					</div>
				</div>
			</div>
		</div>

		<!-- Add Slot Modal -->
		<Teleport to="body">
			<div
				class="modal-overlay"
				v-if="showAddSlotModal"
				@click.self="showAddSlotModal = false"
			>
				<div class="modal">
					<h2>{{ t('dashboard.slotModal.title') }}</h2>
					<div class="form-group">
						<label class="form-label">{{
							t('dashboard.slotModal.dateTime')
						}}</label>
						<input
							v-model="newSlot.startsAt"
							type="datetime-local"
							class="form-input"
						/>
					</div>
					<div class="form-group">
						<label class="form-label">{{
							t('dashboard.slotModal.duration')
						}}</label>
						<select v-model="newSlot.durationMinutes" class="form-input">
							<option :value="30">30 {{ t('dashboard.min') }}</option>
							<option :value="60">60 {{ t('dashboard.min') }}</option>
							<option :value="90">90 {{ t('dashboard.min') }}</option>
							<option :value="120">120 {{ t('dashboard.min') }}</option>
						</select>
					</div>
					<div class="form-group">
						<label class="form-label">{{
							t('dashboard.slotModal.note')
						}}</label>
						<input
							v-model="newSlot.note"
							type="text"
							class="form-input"
							:placeholder="t('dashboard.optional')"
						/>
					</div>
					<div class="modal-footer">
						<button class="btn-ghost" @click="showAddSlotModal = false">
							{{ t('common.cancel') }}
						</button>
						<button class="btn-primary" @click="addSlot">
							{{ t('common.save') }}
						</button>
					</div>
				</div>
			</div>
		</Teleport>

		<!-- Template Modal -->
		<Teleport to="body">
			<div
				class="modal-overlay"
				v-if="showTemplateModal"
				@click.self="showTemplateModal = false"
			>
				<div class="modal modal-wide">
					<h2>{{ t('dashboard.weekTemplate') }}</h2>
					<p class="modal-hint">
						{{ t('dashboard.weekTemplateHint') }}
					</p>
					<div v-for="(day, i) in weekTemplate" :key="i" class="template-row">
						<label class="template-day">
							<input type="checkbox" v-model="day.isActive" />
							{{ dayFullNames[i] }}
						</label>
						<input
							v-model="day.startTime"
							type="time"
							class="form-input time-input"
							:disabled="!day.isActive"
						/>
						<span class="separator">—</span>
						<input
							v-model="day.endTime"
							type="time"
							class="form-input time-input"
							:disabled="!day.isActive"
						/>
						<select
							v-model="day.slotDurationMinutes"
							class="form-input dur-input"
							:disabled="!day.isActive"
						>
							<option :value="30">30 {{ t('dashboard.min') }}</option>
							<option :value="60">60 {{ t('dashboard.min') }}</option>
							<option :value="90">90 {{ t('dashboard.min') }}</option>
						</select>
					</div>
					<div class="modal-footer">
						<button class="btn-ghost" @click="showTemplateModal = false">
							{{ t('common.cancel') }}
						</button>
						<button
							class="btn-primary"
							@click="applyTemplate"
							:disabled="applyingTemplate"
						>
							{{
								applyingTemplate
									? t('dashboard.applying')
									: t('dashboard.apply')
							}}
						</button>
					</div>
				</div>
			</div>
		</Teleport>
	</div>
</template>

<script setup lang="ts">
import Icon from '@/components/ui/Icon.vue'
import { scheduleApi } from '@/api'
import { getDateLocale } from '@/i18n/dateLocale'
import { useBookingsStore } from '@/stores/bookings'
import { useCalendarStore } from '@/stores/calendar'
import {
	eachDayOfInterval,
	endOfMonth,
	endOfWeek,
	format,
	isSameDay,
	isToday,
	startOfMonth,
	startOfWeek,
} from 'date-fns'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

const { t, locale } = useI18n()
const dateLocale = computed(() => getDateLocale(locale.value))

const calendar = useCalendarStore()
const bookingsStore = useBookingsStore()

const showAddSlotModal = ref(false)
const showTemplateModal = ref(false)
const applyingTemplate = ref(false)

const newSlot = ref({ startsAt: '', durationMinutes: 60, note: '' })

const dayNames = computed(() => [
	t('dashboard.dayNames.mon'),
	t('dashboard.dayNames.tue'),
	t('dashboard.dayNames.wed'),
	t('dashboard.dayNames.thu'),
	t('dashboard.dayNames.fri'),
	t('dashboard.dayNames.sat'),
	t('dashboard.dayNames.sun'),
])

const dayFullNames = computed(() => [
	t('schedule.daysOfWeek.monday'),
	t('schedule.daysOfWeek.tuesday'),
	t('schedule.daysOfWeek.wednesday'),
	t('schedule.daysOfWeek.thursday'),
	t('schedule.daysOfWeek.friday'),
	t('schedule.daysOfWeek.saturday'),
	t('schedule.daysOfWeek.sunday'),
])

const weekTemplate = ref(
	Array.from({ length: 7 }, (_, i) => ({
		dayOfWeek: i,
		startTime: '09:00',
		endTime: '18:00',
		slotDurationMinutes: 60,
		isActive: i < 5,
	})),
)

const monthLabel = computed(() =>
	format(calendar.currentMonth, 'LLLL yyyy', {
		locale: dateLocale.value,
	}).replace(/^./, c => c.toUpperCase()),
)

const selectedDateLabel = computed(() => {
	const formatPattern = locale.value === 'en' ? 'MMMM dd' : 'dd MMMM'
	return format(calendar.selectedDate, formatPattern, {
		locale: dateLocale.value,
	})
})

const calendarCells = computed(() => {
	const month = calendar.currentMonth
	const start = startOfWeek(startOfMonth(month), { weekStartsOn: 1 })
	const end = endOfWeek(endOfMonth(month), { weekStartsOn: 1 })
	const days = eachDayOfInterval({ start, end })

	return days.map(date => ({
		key: date.toISOString(),
		date,
		day: date.getDate(),
		otherMonth: date.getMonth() !== month.getMonth(),
		isToday: isToday(date),
		isSelected: isSameDay(date, calendar.selectedDate),
		status: calendar.dayStatus[format(date, 'yyyy-MM-dd')],
	}))
})

const todayBookings = computed(() => {
	const key = format(new Date(), 'yyyy-MM-dd')
	return (calendar.slotsByDate[key] || []).filter(s => s.status === 'booked')
		.length
})

const freeSlots = computed(
	() => calendar.slots.filter(s => s.status === 'free').length,
)

const weekSlots = computed(() => {
	const start = startOfWeek(new Date(), { weekStartsOn: 1 })
	const end = endOfWeek(new Date(), { weekStartsOn: 1 })
	return calendar.slots.filter(s => {
		const d = new Date(s.startsAt)
		return d >= start && d <= end
	}).length
})

function formatTime(iso: string) {
	return format(new Date(iso), 'HH:mm')
}

function formatDate(iso: string) {
	return format(new Date(iso), 'dd MMM', { locale: dateLocale.value })
}

function initials(client: any) {
	return `${client.firstName?.[0] || ''}${client.lastName?.[0] || ''}`.toUpperCase()
}

const avatarColors = [
	'#7c6aff',
	'#34d399',
	'#f5c04a',
	'#f87171',
	'#29b6f6',
	'#a78bfa',
]
function avatarColor(name: string) {
	return avatarColors[name.charCodeAt(0) % avatarColors.length]
}

async function addSlot() {
	if (!newSlot.value.startsAt) return
	try {
		await calendar.addSlot({
			startsAt: new Date(newSlot.value.startsAt).toISOString(),
			durationMinutes: newSlot.value.durationMinutes,
			note: newSlot.value.note || undefined,
		})
		showAddSlotModal.value = false
		newSlot.value = { startsAt: '', durationMinutes: 60, note: '' }
	} catch (e: any) {
		const msg = e.response?.data?.message || 'Не удалось создать слот'
		alert(msg)
	}
}

async function deleteSlot(id: string) {
	if (confirm(t('dashboard.deleteSlotConfirm'))) await calendar.deleteSlot(id)
}

async function confirmBooking(id: string) {
	await bookingsStore.confirm(id)
	await calendar.fetchMonth()
}

async function cancelBooking(id: string) {
	const reason = prompt(t('dashboard.cancelReason'))
	if (reason === null) return
	await bookingsStore.cancel(id, reason || undefined)
	await calendar.fetchMonth()
}

async function applyTemplate() {
	applyingTemplate.value = true
	try {
		await scheduleApi.upsertTemplates(
			weekTemplate.value.map(d => ({
				...d,
				slotDurationMinutes: Number(d.slotDurationMinutes),
			})),
		)
		await calendar.applyTemplate()
		showTemplateModal.value = false
	} finally {
		applyingTemplate.value = false
	}
}

onMounted(() => {
	calendar.fetchMonth()
	bookingsStore.fetchBookings()
})
</script>

<style scoped>
.page {
	min-height: 100vh;
	font-family: system-ui, sans-serif;
}
.topbar {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 20px 32px;
	border-bottom: 1px solid rgba(var(--overlay),0.07);
	background: var(--surface);
	position: sticky;
	top: 0;
	z-index: 10;
	backdrop-filter: blur(10px);
}
.topbar h1 {
	font-size: 22px;
	font-weight: 600;
}
.topbar-actions {
	display: flex;
	gap: 10px;
}
.content {
	padding: 28px 32px;
	display: flex;
	flex-direction: column;
	gap: 20px;
}

/* Stats */
.stats-grid {
	display: grid;
	grid-template-columns: repeat(4, 1fr);
	gap: 16px;
}
.stat-card {
	background: var(--surface);
	border: 1px solid rgba(var(--overlay),0.07);
	border-radius: 14px;
	padding: 18px;
}
.stat-label {
	font-size: 11px;
	color: var(--muted);
	text-transform: uppercase;
	letter-spacing: 0.8px;
}
.stat-value {
	font-size: 32px;
	font-weight: 700;
	margin-top: 6px;
	font-family: inherit;
}
.stat-value.accent {
	color: var(--accent2);
}
.stat-value.green {
	color: var(--green);
}
.stat-value.gold {
	color: var(--gold);
}
.stat-value.red {
	color: var(--red);
}

/* Layout */
.split {
	display: grid;
	grid-template-columns: 1fr 340px;
	gap: 20px;
}
.card {
	background: var(--surface);
	border: 1px solid rgba(var(--overlay),0.07);
	border-radius: 16px;
	padding: 24px;
}
.card-header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	margin-bottom: 20px;
}
.card-header h2 {
	font-size: 17px;
	font-weight: 600;
}
.date-label {
	font-size: 13px;
	color: var(--muted);
}

/* Calendar */
.cal-nav {
	display: flex;
	gap: 8px;
}
.nav-btn {
	width: 30px;
	height: 30px;
	border-radius: 8px;
	background: var(--surface2);
	border: 1px solid rgba(var(--overlay),0.07);
	color: var(--light);
	cursor: pointer;
	font-size: 16px;
	display: flex;
	align-items: center;
	justify-content: center;
	transition: all 0.15s;
}
.nav-btn:hover {
	background: var(--surface2);
	color: var(--text);
}
.today-btn {
	width: auto;
	padding: 0 10px;
	font-size: 11px;
	font-family: system-ui, sans-serif;
}

.cal-grid {
	display: grid;
	grid-template-columns: repeat(7, 1fr);
	gap: 3px;
}
.day-name {
	text-align: center;
	font-size: 11px;
	color: var(--muted);
	padding: 4px 0 8px;
	text-transform: uppercase;
}
.day-cell {
	aspect-ratio: 1;
	width: 90px;
	height: 90px;
	margin: 5px;
	display: flex;
	align-items: center;
	justify-content: center;
	border-radius: 9px;
	font-size: 13px;
	color: var(--light);
	cursor: pointer;
	transition: all 0.15s;
	border: 1px solid transparent;
}
.day-cell:hover:not(.other-month) {
	background: var(--surface2);
	color: var(--text);
}
.day-cell.other-month {
	color: var(--muted);
	pointer-events: none;
}
.day-cell.today {
	border-color: rgba(124, 106, 255, 0.5);
	font-weight: 600;
}
.day-cell.selected {
	background: var(--accent) !important;
	color: white !important;
	border-color: var(--accent);
	font-weight: 600;
	box-shadow: 0 4px 14px rgba(124, 106, 255, 0.4);
}
.day-cell.has-free {
	background: rgba(52, 211, 153, 0.12);
	color: var(--green);
}
.day-cell.has-free:hover {
	background: rgba(52, 211, 153, 0.22);
}
.day-cell.has-partial {
	background: rgba(245, 192, 74, 0.12);
	color: var(--gold);
}
.day-cell.has-partial:hover {
	background: rgba(245, 192, 74, 0.22);
}
.day-cell.has-full {
	background: rgba(248, 113, 113, 0.12);
	color: var(--red);
}
.day-cell.has-full:hover {
	background: rgba(248, 113, 113, 0.22);
}

.legend {
	display: flex;
	gap: 16px;
	margin-top: 14px;
	padding-top: 14px;
	border-top: 1px solid rgba(var(--overlay),0.07);
}
.legend-item {
	display: flex;
	align-items: center;
	gap: 5px;
	font-size: 11px;
	color: var(--muted);
}
.legend-color {
	width: 14px;
	height: 14px;
	border-radius: 4px;
}
.legend-color.green {
	background: rgba(52, 211, 153, 0.15);
	border: 1px solid rgba(52, 211, 153, 0.3);
}
.legend-color.gold {
	background: rgba(245, 192, 74, 0.15);
	border: 1px solid rgba(245, 192, 74, 0.3);
}
.legend-color.red {
	background: rgba(248, 113, 113, 0.15);
	border: 1px solid rgba(248, 113, 113, 0.3);
}

/* Slots */
.slots-card {
	display: flex;
	flex-direction: column;
}
.slots-list {
	display: flex;
	flex-direction: column;
	gap: 6px;
	flex: 1;
	margin-bottom: 12px;
}
.slot-item {
	display: flex;
	align-items: center;
	gap: 10px;
	padding: 9px 12px;
	border-radius: 10px;
	border: 1px solid rgba(var(--overlay),0.07);
	font-size: 13px;
}
.slot-item.free {
	background: rgba(52, 211, 153, 0.07);
	border-color: rgba(52, 211, 153, 0.2);
}
.slot-item.booked {
	background: rgba(245, 192, 74, 0.07);
	border-color: rgba(245, 192, 74, 0.2);
}
.slot-item.blocked {
	background: rgba(var(--overlay),0.02);
}
.slot-time {
	font-weight: 600;
	font-size: 14px;
	min-width: 40px;
}
.slot-info {
	flex: 1;
	display: flex;
	flex-direction: column;
	gap: 1px;
}
.slot-service {
	font-size: 11px;
	color: var(--muted);
}
.slot-del {
	width: 22px;
	height: 22px;
	border-radius: 6px;
	background: transparent;
	border: 1px solid rgba(248, 113, 113, 0.2);
	color: var(--red);
	cursor: pointer;
	font-size: 14px;
	display: flex;
	align-items: center;
	justify-content: center;
	transition: all 0.15s;
}
.slot-del:hover {
	background: rgba(248, 113, 113, 0.1);
}
.loading,
.empty {
	color: var(--muted);
	font-size: 13px;
	text-align: center;
	padding: 20px 0;
	flex: 1;
}
.btn-add-slot {
	width: 100%;
	padding: 9px;
	border-radius: 10px;
	border: 1px dashed rgba(124, 106, 255, 0.3);
	background: transparent;
	color: var(--accent2);
	font-size: 13px;
	cursor: pointer;
	transition: all 0.2s;
	font-family: system-ui, sans-serif;
}
.btn-add-slot:hover {
	background: rgba(124, 106, 255, 0.08);
}

/* Pending bookings */
.bookings-list {
	display: flex;
	flex-direction: column;
	gap: 1px;
}
.booking-row {
	display: flex;
	align-items: center;
	gap: 16px;
	padding: 12px;
	border-radius: 10px;
	transition: background 0.15s;
}
.booking-row:hover {
	background: rgba(var(--overlay),0.02);
}
.booking-client {
	display: flex;
	align-items: center;
	gap: 10px;
	min-width: 180px;
}
.avatar {
	width: 34px;
	height: 34px;
	border-radius: 50%;
	display: flex;
	align-items: center;
	justify-content: center;
	font-size: 12px;
	font-weight: 600;
}
.client-name {
	font-size: 13px;
	font-weight: 500;
}
.client-handle {
	font-size: 11px;
	color: var(--muted);
}
.booking-details {
	flex: 1;
	font-size: 13px;
	color: var(--light);
}
.booking-actions {
	display: flex;
	gap: 8px;
}
.btn-confirm {
	padding: 6px 14px;
	border-radius: 8px;
	background: rgba(52, 211, 153, 0.1);
	color: var(--green);
	border: 1px solid rgba(52, 211, 153, 0.2);
	cursor: pointer;
	font-size: 12px;
	font-weight: 500;
	transition: all 0.15s;
	font-family: system-ui, sans-serif;
}
.btn-confirm:hover {
	background: rgba(52, 211, 153, 0.2);
}
.btn-cancel-sm {
	padding: 6px 10px;
	border-radius: 8px;
	background: transparent;
	color: var(--red);
	border: 1px solid rgba(248, 113, 113, 0.2);
	cursor: pointer;
	font-size: 12px;
	transition: all 0.15s;
	font-family: system-ui, sans-serif;
}
.btn-cancel-sm:hover {
	background: rgba(248, 113, 113, 0.1);
}

/* Buttons */
.btn-ghost {
	padding: 8px 16px;
	border-radius: 10px;
	background: transparent;
	border: 1px solid rgba(var(--overlay),0.1);
	color: var(--light);
	font-size: 13px;
	cursor: pointer;
	transition: all 0.15s;
	font-family: system-ui, sans-serif;
}
.btn-ghost:hover {
	background: var(--surface2);
	color: var(--text);
}
.btn-primary {
	padding: 8px 18px;
	border-radius: 10px;
	background:var(--accent);
	color: white;
	font-size: 13px;
	font-weight: 500;
	border: none;
	cursor: pointer;
	transition: all 0.2s;
	font-family: system-ui, sans-serif;
}
.btn-primary:hover {
	transform: translateY(-1px);
	box-shadow: 0 4px 20px rgba(124, 106, 255, 0.4);
}
.btn-primary:disabled {
	opacity: 0.5;
	cursor: not-allowed;
	transform: none;
}

/* Modal */
.modal-overlay {
	position: fixed;
	inset: 0;
	background: rgba(0, 0, 0, 0.6);
	backdrop-filter: blur(6px);
	display: flex;
	align-items: center;
	justify-content: center;
	z-index: 100;
}
.modal {
	background: var(--surface);
	border: 1px solid rgba(var(--overlay),0.1);
	border-radius: 20px;
	padding: 32px;
	width: 440px;
	max-width: 90vw;
	box-shadow: 0 20px 60px rgba(0, 0, 0, 0.6);
}
.modal-wide {
	width: 560px;
}
.modal h2 {
	font-size: 18px;
	font-weight: 600;
	margin-bottom: 6px;
}
.modal-hint {
	font-size: 13px;
	color: var(--muted);
	margin-bottom: 20px;
}
.modal-footer {
	display: flex;
	gap: 10px;
	justify-content: flex-end;
	margin-top: 24px;
}
.form-group {
	margin-bottom: 14px;
}
.form-label {
	display: block;
	font-size: 11px;
	color: var(--muted);
	margin-bottom: 7px;
	text-transform: uppercase;
	letter-spacing: 0.6px;
}
.form-input {
	width: 100%;
	background: var(--surface2);
	border: 1px solid rgba(var(--overlay),0.07);
	border-radius: 10px;
	padding: 10px 13px;
	font-size: 13px;
	color: var(--text);
	font-family: system-ui, sans-serif;
	outline: none;
	transition: border-color 0.2s;
}
.form-input:focus {
	border-color: var(--accent);
}
.form-input:disabled {
	opacity: 0.4;
}

/* Template */
.template-row {
	display: flex;
	align-items: center;
	gap: 10px;
	padding: 10px 0;
	border-bottom: 1px solid rgba(var(--overlay),0.05);
	font-size: 13px;
}
.template-day {
	display: flex;
	align-items: center;
	gap: 8px;
	width: 130px;
	cursor: pointer;
}
.template-day input {
	accent-color: var(--accent);
}
.time-input {
	flex: 1;
	padding: 7px 10px !important;
}
.dur-input {
	width: 90px;
	padding: 7px 10px !important;
}
.separator {
	color: var(--muted);
}

/* Tablet Responsive */
@media (max-width: 1100px) {
	.stats-grid {
		grid-template-columns: repeat(2, 1fr);
	}
	.split {
		grid-template-columns: 1fr;
	}
}

/* Mobile Responsive */
@media (max-width: 768px) {
	.topbar {
		padding: 16px 20px;
		flex-wrap: wrap;
		gap: 12px;
	}

	.topbar h1 {
		font-size: 20px;
		width: 100%;
	}

	.topbar-actions {
		width: 100%;
		justify-content: stretch;
	}

	.topbar-actions .btn-ghost,
	.topbar-actions .btn-primary {
		flex: 1;
		padding: 10px 14px;
		font-size: 12px;
	}

	.content {
		padding: 20px 16px;
		gap: 16px;
	}

	.stats-grid {
		grid-template-columns: repeat(2, 1fr);
		gap: 12px;
	}

	.stat-card {
		padding: 14px;
	}

	.stat-label {
		font-size: 10px;
	}

	.stat-value {
		font-size: 26px;
		margin-top: 4px;
	}

	.card {
		padding: 16px;
	}

	.card-header h2 {
		font-size: 16px;
	}

	/* Calendar adjustments */
	.cal-grid {
		gap: 2px;
	}

	.day-cell {
		width: auto;
		height: auto;
		aspect-ratio: 1;
		margin: 2px;
		font-size: 12px;
		border-radius: 6px;
	}

	.day-name {
		font-size: 10px;
		padding: 2px 0 6px;
	}

	.legend {
		flex-wrap: wrap;
		gap: 10px;
	}

	.legend-item {
		font-size: 10px;
	}

	/* Slots */
	.slot-item {
		padding: 8px 10px;
		font-size: 12px;
	}

	.slot-time {
		font-size: 13px;
	}

	.slot-service {
		font-size: 10px;
	}

	/* Bookings */
	.booking-row {
		flex-direction: column;
		align-items: stretch;
		gap: 12px;
		padding: 14px;
	}

	.booking-client {
		min-width: auto;
	}

	.booking-details {
		font-size: 12px;
	}

	.booking-actions {
		width: 100%;
	}

	.btn-confirm,
	.btn-cancel-sm {
		flex: 1;
		justify-content: center;
		padding: 8px 12px;
	}

	/* Modal */
	.modal {
		padding: 24px;
		width: 90vw;
		max-width: 400px;
	}

	.modal-wide {
		width: 90vw;
		max-width: 500px;
	}

	.template-row {
		flex-wrap: wrap;
		gap: 8px;
	}

	.template-day {
		width: 100%;
	}

	.time-input,
	.dur-input {
		flex: 1;
	}
}

/* Small Mobile */
@media (max-width: 480px) {
	.topbar {
		padding: 12px 16px;
	}

	.topbar h1 {
		font-size: 18px;
	}

	.topbar-actions .btn-ghost,
	.topbar-actions .btn-primary {
		font-size: 11px;
		padding: 8px 10px;
	}

	.content {
		padding: 16px 12px;
	}

	.stats-grid {
		grid-template-columns: 1fr;
		gap: 10px;
	}

	.stat-card {
		padding: 12px;
		display: flex;
		justify-content: space-between;
		align-items: center;
	}

	.stat-value {
		font-size: 28px;
		margin-top: 0;
	}

	.card {
		padding: 12px;
		border-radius: 12px;
	}

	.day-cell {
		font-size: 11px;
		margin: 1px;
	}

	.cal-nav {
		gap: 6px;
	}

	.nav-btn {
		width: 28px;
		height: 28px;
		font-size: 14px;
	}

	.today-btn {
		padding: 0 8px;
		font-size: 10px;
	}

	.modal {
		padding: 20px;
	}

	.modal h2 {
		font-size: 16px;
	}

	.form-input {
		padding: 9px 12px;
		font-size: 13px;
	}

	.btn-primary,
	.btn-ghost {
		padding: 10px 14px;
		font-size: 12px;
	}
}
</style>
