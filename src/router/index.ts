import { createRouter, createWebHistory } from 'vue-router'
import { trackPageView } from '@/utils/analytics'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'weather',
      component: () => import('@/views/HomeWeatherView.vue'),
      meta: { title: '情绪站 · 晴雨间' }
    },
    {
      path: '/treehole',
      name: 'treehole',
      component: () => import('@/views/TreeholeView.vue'),
      meta: { title: '匿名树洞 · 晴雨间' }
    },
    {
      path: '/secrets',
      name: 'secrets',
      component: () => import('@/views/SecretsView.vue'),
      meta: { title: '不能说的秘密 · 晴雨间' }
    },
    {
      path: '/shredder',
      name: 'shredder',
      component: () => import('@/views/ShredderView.vue'),
      meta: { title: '私密发泄空间 · 晴雨间' }
    },
    {
      path: '/profile',
      name: 'profile',
      component: () => import('@/views/ProfileView.vue'),
      meta: { title: '个人空间 · 晴雨间' }
    },
    {
      path: '/auth',
      name: 'auth',
      component: () => import('@/views/AuthView.vue'),
      meta: { title: '登录 · 晴雨间' }
    },
    {
      path: '/admin',
      name: 'admin',
      component: () => import('@/views/AdminView.vue'),
      meta: { title: '内容审核与运营看板 · 晴雨间' }
    },
    // 兼容推广期常见手输短路径别名
    { path: '/login', redirect: '/auth' },
    { path: '/secret', redirect: '/secrets' },
    { path: '/mood', redirect: '/' },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('@/views/NotFoundView.vue'),
      meta: { title: '页面走丢了 · 晴雨间' }
    }
  ],
  scrollBehavior() {
    return { top: 0, behavior: 'smooth' }
  }
})

router.afterEach((to) => {
  if (typeof document !== 'undefined' && to.meta.title) {
    document.title = String(to.meta.title)
  }
  trackPageView(to.path)
})

export default router
