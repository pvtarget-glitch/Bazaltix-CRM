<template>
	<div class="page">
		<div class="topbar">
			<h1>{{ t('settings.title') }}</h1>
		</div>

		<div class="content">
			<BzCard class="card" :title="t('settings.profile')">

				<div class="form-group">
					<label>{{ t('settings.form.name') }}</label>
					<input v-model="form.name" type="text" />
				</div>

				<div class="form-group">
					<label>{{ t('settings.form.email') }}</label>
					<input v-model="form.email" type="email" disabled />
				</div>

				<div class="form-group">
					<label>{{ t('settings.form.phone') }}</label>
					<input v-model="form.phone" type="tel" />
				</div>

				<div class="form-group">
					<label>{{ t('settings.form.description') }}</label>
					<textarea v-model="form.description" rows="3"></textarea>
				</div>

				<div class="form-group">
					<label>{{ t('settings.language') }}</label>
					<div class="language-selector">
						<button
							v-for="lang in languages"
							:key="lang.code"
							class="lang-btn"
							:class="{ active: locale === lang.code }"
							@click="changeLanguage(lang.code)"
						>
							<span class="lang-flag">{{ lang.flag }}</span>
							<span class="lang-name">{{ lang.name }}</span>
						</button>
					</div>
				</div>

				<button class="btn-save" @click="saveSettings">
					{{ t('common.save') }}
				</button>
			</BzCard>
			<form class="card password" @submit.prevent="changePassword">
				<h2>{{ t('passwordChange.title') }}</h2>
				<p>{{ t('passwordChange.hint') }}</p>
				<div class="form-group">
					<label for="current">{{ t('passwordChange.current') }}</label>
					<input id="current" type="password" v-model="current" autocomplete="current-password" required minlength="8">
				</div>
				<div class="form-group">
					<label for="next">{{ t('passwordChange.next') }}</label>
					<input id="next" type="password" v-model="next" autocomplete="new-password" required minlength="8">
				</div>
				<div class="form-group">
					<label for="confirm">{{ t('passwordChange.confirm') }}</label>
					<input id="confirm" type="password" v-model="confirmation" autocomplete="new-password" required minlength="8">
				</div>
				<p v-if="message" role="alert">{{ message }}</p>
				<button class="btn-save" type="submit" :disabled="saving">{{ t('passwordChange.title') }}</button>
			</form>
		</div>
	</div>
</template>

<script setup lang="ts">
import BzCard from '@/foundation/BzCard.vue'
import { mastersApi } from '@/api'
import { useLocale } from '@/composables/useLocale'
import { useAuthStore } from '@/stores/auth'
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const auth = useAuthStore()
const { locale, setLocale } = useLocale()

const current = ref('')
const next = ref('')
const confirmation = ref('')
const message = ref('')
const saving = ref(false)

async function changePassword() {
	if (saving.value) return
	if (next.value !== confirmation.value) {
		message.value = t('passwordChange.mismatch')
		return
	}
	if (new TextEncoder().encode(next.value).length > 72) {
		message.value = t('setup.long')
		return
	}
	saving.value = true
	message.value = ''
	try {
		await mastersApi.changePassword(current.value, next.value)
		current.value = next.value = confirmation.value = ''
		await auth.logout()
	} catch (error: any) {
		const status = error.response?.status
		message.value = t(status === 403 ? 'passwordChange.wrong'
			: status === 400 ? 'passwordChange.different' : 'passwordChange.failed')
	} finally {
		saving.value = false
	}
}

const form = ref({
	name: '',
	email: '',
	phone: '',
	description: '',
})

const languages = [
	{ code: 'ru', name: 'Русский', flag: 'RU' },
	{ code: 'en', name: 'English', flag: 'EN' },
]

onMounted(() => {
	if (auth.master) {
		form.value = {
			name: auth.master.name,
			email: auth.master.email,
			phone: auth.master.phone || '',
			description: auth.master.description || '',
		}
	}
})

async function changeLanguage(lang: string) {
    if (lang !== 'ru' && lang !== 'en') return
	await setLocale(lang)
}

async function saveSettings() {
	try {
		const { name, phone, description } = form.value
        Object.assign(auth.master, await mastersApi.updateMe({name, phone, description}))
		alert(t('settings.success'))
	} catch (error) {
		console.error('Failed to save settings:', error)
		alert(t('errors.general'))
	}
}
</script>

<style scoped>
.password { margin-top: 20px; }
.password p { margin-bottom: 18px; color: var(--muted); font-size: 14px; }
.password [role=alert] { color: var(--red); }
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
.content {
	padding: 28px 32px;
	max-width: 600px;
}
.card {
	background: var(--surface);
	border: 1px solid rgba(var(--overlay),0.07);
	border-radius: 16px;
	padding: 24px;
}
.card :deep(h2) {
	font-size: 16px;
	font-weight: 600;
	margin-bottom: 20px;
	color: var(--text);
}
.form-group {
	margin-bottom: 20px;
}
.form-group label {
	display: block;
	font-size: 12px;
	color: var(--muted);
	margin-bottom: 8px;
	font-weight: 500;
	text-transform: uppercase;
	letter-spacing: 0.5px;
}
.form-group input,
.form-group textarea {
	width: 100%;
	padding: 10px 14px;
	border-radius: 8px;
	background: rgba(var(--overlay),0.03);
	border: 1px solid rgba(var(--overlay),0.07);
	color: var(--text);
	font-size: 14px;
	font-family: system-ui, sans-serif;
	transition: all 0.15s;
}
.form-group input:focus,
.form-group textarea:focus {
	outline: none;
	border-color: rgba(124, 106, 255, 0.3);
	background: rgba(var(--overlay),0.05);
}
.form-group input:disabled {
	opacity: 0.5;
	cursor: not-allowed;
}
.form-group textarea {
	resize: vertical;
	min-height: 80px;
}
.language-selector {
	display: flex;
	gap: 12px;
}
.lang-btn {
	flex: 1;
	display: flex;
	align-items: center;
	gap: 8px;
	padding: 12px 16px;
	border-radius: 10px;
	background: rgba(var(--overlay),0.03);
	border: 1px solid rgba(var(--overlay),0.07);
	color: var(--light);
	cursor: pointer;
	transition: all 0.15s;
	font-family: system-ui, sans-serif;
}
.lang-btn:hover {
	background: rgba(var(--overlay),0.05);
	border-color: rgba(var(--overlay),0.12);
}
.lang-btn.active {
	background: rgba(124, 106, 255, 0.15);
	border-color: rgba(124, 106, 255, 0.3);
	color: var(--accent2);
}
.lang-flag {
	font-size: 20px;
}
.lang-name {
	font-size: 14px;
	font-weight: 500;
}
.btn-save {
	width: 100%;
	padding: 12px;
	border-radius: 10px;
	background:var(--accent);
	border: none;
	color: white;
	font-size: 14px;
	font-weight: 500;
	cursor: pointer;
	transition: all 0.15s;
	font-family: system-ui, sans-serif;
	margin-top: 8px;
}
.btn-save:hover {
	background:var(--accent);color:white;
	transform: translateY(-1px);
	box-shadow: 0 4px 12px rgba(124, 106, 255, 0.3);
}

/* Tablet Responsive */
@media (max-width: 1024px) {
	.topbar {
		padding: 16px 24px;
	}

	.content {
		padding: 24px;
		max-width: 100%;
	}
}

/* Mobile Responsive */
@media (max-width: 768px) {
	.topbar {
		padding: 16px 20px;
	}

	.topbar h1 {
		font-size: 20px;
	}

	.content {
		padding: 20px 16px;
	}

	.card {
		padding: 20px;
	}

	.card :deep(h2) {
		font-size: 15px;
		margin-bottom: 18px;
	}

	.form-group {
		margin-bottom: 18px;
	}

	.form-group label {
		font-size: 11px;
		margin-bottom: 7px;
	}

	.form-group input,
	.form-group textarea {
		padding: 9px 13px;
		font-size: 13px;
	}

	.language-selector {
		flex-direction: column;
		gap: 10px;
	}

	.lang-btn {
		padding: 10px 14px;
	}

	.lang-flag {
		font-size: 18px;
	}

	.lang-name {
		font-size: 13px;
	}

	.btn-save {
		padding: 11px;
		font-size: 13px;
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

	.content {
		padding: 16px 12px;
	}

	.card {
		padding: 18px;
		border-radius: 12px;
	}

	.card :deep(h2) {
		font-size: 14px;
		margin-bottom: 16px;
	}

	.form-group {
		margin-bottom: 16px;
	}

	.form-group label {
		font-size: 10px;
	}

	.form-group input,
	.form-group textarea {
		padding: 8px 12px;
		font-size: 13px;
		border-radius: 7px;
	}

	.form-group textarea {
		min-height: 70px;
	}

	.language-selector {
		gap: 8px;
	}

	.lang-btn {
		padding: 9px 12px;
		border-radius: 8px;
	}

	.lang-flag {
		font-size: 16px;
	}

	.lang-name {
		font-size: 12px;
	}

	.btn-save {
		padding: 10px;
		font-size: 13px;
		border-radius: 8px;
	}
}
</style>
