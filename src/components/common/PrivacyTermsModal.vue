<script setup lang="ts">
import { ShieldCheck, X } from 'lucide-vue-next'

const props = defineProps<{
  visible: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()
</script>

<template>
  <Teleport to="body">
    <Transition name="fade-slide">
      <div
        v-if="props.visible"
        class="modal-mask"
        role="dialog"
        aria-modal="true"
        aria-label="隐私政策与社区治理说明"
        @click.self="emit('close')"
      >
        <div class="glass-card-strong terms-card">
          <div class="terms-head">
            <div class="head-left">
              <ShieldCheck :size="20" class="shield-ico" />
              <h2 class="serif-title">隐私政策与社区治理说明</h2>
            </div>
            <button type="button" class="close-btn" aria-label="关闭" @click="emit('close')">
              <X :size="18" />
            </button>
          </div>

          <div class="terms-body">
            <section>
              <h3>1. 情绪档案：数据库内核级隔离，仅本人可见</h3>
              <p>
                你在「情绪站」记录的情绪状态、浓度、文字备注与「当时在听」曲目，在服务端受 PostgreSQL 行级安全策略（RLS）严格保护，仅你本人的登录会话可读取与删除，永远不会同步至树洞或秘密漂流瓶，也不存在任何查询他人情绪的接口。
              </p>
            </section>

            <section>
              <h3>2. 私密碎纸机：零网络上传，销毁即清空</h3>
              <p>
                「碎纸机」中的全部输入仅驻留于你当前浏览器的本地内存，触发碎纸、融雨或吹散动效后立即从内存抹除，绝不向服务器发送任何原文。
              </p>
            </section>

            <section>
              <h3>3. 匿名树洞与「不能说的秘密」：对外匿名，治理有底线</h3>
              <p>
                发布树洞默认对外隐藏昵称与属地（单帖独立化名），「不能说的秘密」严格执行以 1 换 1、无评论、阅后即合不留他人原文。为守护社区免受恶意刷屏、人身攻击或违法违规侵害，系统在后台非公开安全区保留合规治理记录与举报快照，管理员仅可对被举报内容执行下架或对恶意账号限制互动。
              </p>
            </section>

            <section>
              <h3>4. 心理危机温和关怀底线</h3>
              <p>
                当检测到可能涉及自伤或极端痛苦的表达时，系统不会将其公开暴露，而是优先提供 24 小时免费心理援助热线（全国统一心理援助热线 12356 / 希望 24 热线 400-161-9995）与慢呼吸引导。本站点为情绪记录与温柔互助空间，无法替代专业医疗或心理诊疗。
              </p>
            </section>

            <section>
              <h3>5. 最小化运营统计承诺</h3>
              <p>
                为持续优化站点稳定性与访问体验，系统仅采集必要的去标识化数量指标（如页面访问量、推广来源渠道与功能使用次数汇总），绝不采集、分析或向管理员展示任何情绪文字备注、秘密正文或个人隐私内容；进入碎纸机页面后点击销毁操作全程保持零网络请求。
              </p>
            </section>
          </div>

          <div class="terms-foot">
            <button type="button" class="btn-primary" @click="emit('close')">我已了解</button>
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
  z-index: 85;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px;
  background: rgba(11, 18, 32, 0.58);
  backdrop-filter: blur(7px);
}

.terms-card {
  width: 100%;
  max-width: 580px;
  max-height: 86vh;
  display: flex;
  flex-direction: column;
  padding: 24px;
  gap: 16px;
}

.terms-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.head-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.shield-ico {
  color: var(--accent);
}

.terms-head h2 {
  margin: 0;
  font-size: 20px;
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

.terms-body {
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-right: 4px;
}

.terms-body h3 {
  margin: 0 0 5px;
  font-size: 14px;
}

.terms-body p {
  margin: 0;
  font-size: 13px;
  line-height: 1.75;
  color: var(--text-secondary);
}

.terms-foot {
  display: flex;
  justify-content: flex-end;
  padding-top: 6px;
  border-top: 1px solid var(--glass-border-subtle);
}
</style>
