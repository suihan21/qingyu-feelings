import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { dataAdapter } from '@/adapters'
import type { CreateTreeholePayload, TreeholeIntentTag, TreeholePostPublic } from '@/types/domain'
import { useAuthStore } from './authStore'

export const useTreeholeStore = defineStore('treehole', () => {
  const publicPosts = ref<TreeholePostPublic[]>([])
  const myPosts = ref<TreeholePostPublic[]>([])
  const activeTag = ref<TreeholeIntentTag | 'all'>('all')
  const loading = ref(false)

  const totalReceivedHugs = computed(() =>
    myPosts.value.reduce((sum, post) => sum + post.hugCount, 0)
  )

  async function fetchPublicFeed(tag?: TreeholeIntentTag | 'all') {
    if (tag) activeTag.value = tag
    loading.value = true
    try {
      publicPosts.value = await dataAdapter.treehole.listPublicFeed(activeTag.value)
    } finally {
      loading.value = false
    }
  }

  async function fetchMyPosts() {
    const auth = useAuthStore()
    if (!auth.isAuthenticated) {
      myPosts.value = []
      return
    }
    myPosts.value = await dataAdapter.treehole.listMyPosts()
  }

  async function createPost(payload: CreateTreeholePayload) {
    const created = await dataAdapter.treehole.createPost(payload)
    await fetchPublicFeed()
    await fetchMyPosts()
    return created
  }

  async function deletePost(postId: string) {
    await dataAdapter.treehole.deletePost(postId)
    publicPosts.value = publicPosts.value.filter((p) => p.id !== postId)
    myPosts.value = myPosts.value.filter((p) => p.id !== postId)
  }

  async function toggleHug(postId: string) {
    const res = await dataAdapter.treehole.toggleHug(postId)
    for (const list of [publicPosts.value, myPosts.value]) {
      const item = list.find((p) => p.id === postId)
      if (item) {
        item.hugCount = res.hugCount
        item.hasHugged = res.hasHugged
      }
    }
    return res
  }

  async function addReply(postId: string, content: string, isPreset: boolean) {
    const reply = await dataAdapter.treehole.addReply(postId, content, isPreset)
    for (const list of [publicPosts.value, myPosts.value]) {
      const item = list.find((p) => p.id === postId)
      if (item) {
        item.replies.push(reply)
        item.replyCount = item.replies.length
      }
    }
    return reply
  }

  async function reportPost(postId: string, reason: string) {
    await dataAdapter.treehole.reportPost({ postId, reason })
  }

  async function reportReply(replyId: string, reason: string) {
    await dataAdapter.treehole.reportReply(replyId, reason)
  }

  async function hidePostLocally(postId: string) {
    await dataAdapter.treehole.hidePostLocally(postId)
    publicPosts.value = publicPosts.value.filter((p) => p.id !== postId)
  }

  return {
    publicPosts,
    myPosts,
    activeTag,
    loading,
    totalReceivedHugs,
    fetchPublicFeed,
    fetchMyPosts,
    createPost,
    deletePost,
    toggleHug,
    addReply,
    reportPost,
    reportReply,
    hidePostLocally
  }
})
