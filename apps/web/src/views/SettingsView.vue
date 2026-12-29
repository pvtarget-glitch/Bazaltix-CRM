<template>
	<div class="page">
		<div class="topbar">
			<h1>{{ t('settings.title') }}</h1>
		</div>

		<div class="content">
			<div class="card">
				<h2>{{ t('settings.profile') }}</h2>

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
			</div>
		</div>
	</div>
</template>

<script setup lang="ts">
import { mastersApi } from '@/api'
import { useLocale } from '@/composables/useLocale'
import { useAuthStore } from '@/stores/auth'
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const auth = useAuthStore()
const { locale, setLocale } = useLocale()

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
.page {
	min-height: 100vh;
	font-family: 'DM Sans', sans-serif;
}
.topbar {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 20px 32px;
	border-bottom: 1px solid rgba(255, 255, 255, 0.07);
	background: rgba(20, 23, 31, 0.8);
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
	background: #14171f;
	border: 1px solid rgba(255, 255, 255, 0.07);
	border-radius: 16px;
	padding: 24px;
}
.card h2 {
	font-size: 16px;
	font-weight: 600;
	margin-bottom: 20px;
	color: #f0f0f5;
}
.form-group {
	margin-bottom: 20px;
}
.form-group label {
	display: block;
	font-size: 12px;
	color: #7a7f94;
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
	background: rgba(255, 255, 255, 0.03);
	border: 1px solid rgba(255, 255, 255, 0.07);
	color: #f0f0f5;
	font-size: 14px;
	font-family: 'DM Sans', sans-serif;
	transition: all 0.15s;
}
.form-group input:focus,
.form-group textarea:focus {
	outline: none;
	border-color: rgba(124, 106, 255, 0.3);
	background: rgba(255, 255, 255, 0.05);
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
	background: rgba(255, 255, 255, 0.03);
	border: 1px solid rgba(255, 255, 255, 0.07);
	color: #c2c5d6;
	cursor: pointer;
	transition: all 0.15s;
	font-family: 'DM Sans', sans-serif;
}
.lang-btn:hover {
	background: rgba(255, 255, 255, 0.05);
	border-color: rgba(255, 255, 255, 0.12);
}
.lang-btn.active {
	background: rgba(124, 106, 255, 0.15);
	border-color: rgba(124, 106, 255, 0.3);
	color: #a78bfa;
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
	background: #7c6aff;
	border: none;
	color: white;
	font-size: 14px;
	font-weight: 500;
	cursor: pointer;
	transition: all 0.15s;
	font-family: 'DM Sans', sans-serif;
	margin-top: 8px;
}
.btn-save:hover {
	background: #8b7aff;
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

	.card h2 {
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

	.card h2 {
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
