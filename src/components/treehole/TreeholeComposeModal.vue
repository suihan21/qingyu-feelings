<script setup lang="ts">
import { computed, ref } from 'vue'
import { AlertCircle, EyeOff, Shield, X } from 'lucide-vue-next'
import { INTENT_TAGS } from '@/constants/weather'
import { useTreeholeStore } from '@/stores/treeholeStore'
import { useUiStore } from '@/stores/uiStore'
import type { TreeholeIntentTag } from '@/types/domain'
import { checkContentSafety } from '@/utils/safetyFilter'

const props = defineProps<{
  visible: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'published'): void
  (e: 'crisis'): void
}>()

const treeholeStore = useTreeholeStore()
const ui = useUiStore()

const content = ref('')
const intentTag = ref<TreeholeIntentTag>('hug_only')
const isAnonymous = ref(true)
const submitting = ref(false)
const submitError = ref('')

const liveSafety = computed(() => checkContentSafety(content.value))

async function handleSubmit() {
  submitError.value = ''
  const safety = checkContentSafety(content.value)

  // B 类心理危机：不报错红字，柔和弹出援助关怀卡片，且不清空用户原文
  if (safety.level === 'crisis') {
    emit('crisis')
    return
  }

  // A 类常规违规：前端即时拦截提示
  if (safety.level === 'violation') {
    submitError.value = safety.message || '包含不适合公开发布的内容，请修改后再试'
    return
  }

  submitting.value = true
  try {
    await treeholeStore.createPost({
      content: content.value,
      isAnonymous: isAnonymous.value,
      intentTag: intentTag.value
    })
    content.value = ''
    intentTag.value = 'hug_only'
    isAnonymous.value = true
    ui.showToast('心事已安放进树洞，对外已脱敏隐藏身份', 'success')
    emit('published')
    emit('close')
  } catch (err) {
    submitError.value = err instanceof Error ? err.message : '发布失败，请稍后重试'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <Transition name="fade-slide">
      <div
        v-if="props.visible"
        class="modal-mask"
        role="dialog"
        aria-modal="true"
        aria-label="写一条树洞"
        @click.self="emit('close')"
      >
        <div class="glass-card-strong compose-card">
          <div class="compose-head">
            <div>
              <h2 class="serif-title">放进树洞</h2>
              <p class="compose-sub">倾诉不必完美，你只需要选择自己感到舒服的互动方式。</p>
            </div>
            <button type="button" class="close-btn" aria-label="关闭" @click="emit('close')">
              <X :size="18" />
            </button>
          </div>

          <!-- 意图标签选择 -->
          <div class="tag-picker">
            <button
              v-for="tag in INTENT_TAGS"
              :key="tag.id"
              type="button"
              class="tag-option"
              :class="{ selected: intentTag === tag.id }"
              @click="intentTag = tag.id"
            >
              <strong>{{ tag.label }}</strong>
              <span>{{ tag.description }}</span>
            </button>
          </div>

          <!-- 正文输入 -->
          <div class="textarea-wrap">
            <textarea
              v-model="content"
              rows="5"
              maxlength="500"
              class="compose-textarea"
              placeholder="把想说给树洞听的话写在这里……（请勿包含真实姓名、手机号等个人隐私）"
            />
            <div class="textarea-meta">
              <span>{{ content.length }}/500</span>
            </div>
          </div>

          <!-- 前端第一层违规提示（仅 A 类实时温和提醒；B 类在提交时温柔弹窗） -->
          <div v-if="liveSafety.level === 'violation' || submitError" class="warn-banner">
            <AlertCircle :size="16" />
            <span>{{ submitError || liveSafety.message }}</span>
          </div>

          <!-- 匿名开关与透明治理承诺 -->
          <label class="anon-row">
            <input v-model="isAnonymous" type="checkbox" class="anon-checkbox" />
            <EyeOff :size="16" />
            <div class="anon-copy">
              <strong>对外匿名发布（默认开启 · 单帖生成独立随机化名）</strong>
              <span>
                隐藏昵称与属地，不同帖子不关联同一身份；为守护社区安全，后台仅保留合规治理记录。
              </span>
            </div>
          </label>

          <div class="compose-footer">
            <span class="safe-note">
              <Shield :size="14" />
              <span>你的情绪记录永远不会随树洞公开</span>
            </span>
            <div class="footer-btns">
              <button type="button" class="btn-ghost" @click="emit('close')">先不发了</button>
              <button
                type="button"
                class="btn-primary"
                :disabled="content.trim().length < 2 || submitting"
                @click="handleSubmit"
              >
                {{ submitting ? '安放中…' : '发布到树洞' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.modal-mask {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px;
  background: rgba(11, 18, 32, 0.56);
  backdrop-filter: blur(7px);
}

.compose-card {
  width: 100%;
  max-width: 580px;
  max-height: 90vh;
  overflow-y: auto;
  padding: 26px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.compose-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.compose-head h2 {
  margin: 0 0 4px;
  font-size: 22px;
}

.compose-sub {
  margin: 0;
  font-size: 13px;
  color: var(--text-secondary);
}

.close-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
}

.close-btn:hover {
  background: var(--glass-bg-subtle);
  color: var(--text-primary);
}

.tag-picker {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.tag-option {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
  border: 1.5px solid transparent;
  text-align: left;
  transition: border-color 0.2s ease, background 0.2s ease;
}

.tag-option strong {
  font-size: 13.5px;
}

.tag-option span {
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--text-muted);
}

.tag-option.selected {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.compose-textarea {
  width: 100%;
  resize: vertical;
  min-height: 130px;
  padding: 14px 16px;
  border-radius: var(--radius-md);
  border: 1px solid var(--glass-border-subtle);
  background: var(--glass-bg-subtle);
  font-size: 14.5px;
  line-height: 1.75;
  outline: none;
}

.compose-textarea:focus {
  border-color: var(--accent);
  background: var(--glass-bg-strong);
}

.textarea-meta {
  margin-top: 5px;
  text-align: right;
  font-size: 12px;
  color: var(--text-muted);
}

.warn-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 13px;
  border-radius: var(--radius-md);
  background: var(--danger-soft);
  color: var(--danger);
  font-size: 13px;
}

.anon-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
  cursor: pointer;
}

.anon-checkbox {
  margin-top: 3px;
  accent-color: var(--accent);
}

.anon-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.anon-copy strong {
  font-size: 13px;
}

.anon-copy span {
  font-size: 11.5px;
  line-height: 1.5;
  color: var(--text-muted);
}

.compose-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 4px;
}

.safe-note {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-muted);
}

.footer-btns {
  display: flex;
  gap: 8px;
}

@media (max-width: 640px) {
  .tag-picker {
    grid-template-columns: 1fr;
  }
}
</style>
