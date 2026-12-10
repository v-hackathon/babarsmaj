'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Flag,
  ImagePlus,
  MessageSquare,
  Share2,
  Star,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { CommunityPostCategory, CommunityPostVisibility } from '@babar/shared-types';
import { apiFetch, ApiError, uploadWithProgress } from '@/lib/api';
import { useApp } from '@/components/providers';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Pagination,
  Select,
  Textarea,
} from '@/components/ui/primitives';
import {
  ButtonLoader,
  CardSkeleton,
  FormLoader,
  LazyImage,
  UploadLoader,
} from '@/components/loading';

export function CommunitySharePanel({
  initialCategory = '',
}: {
  initialCategory?: string;
}) {
  const { dict, user, toast } = useApp();
  const qc = useQueryClient();

  const [category, setCategory] = useState<string>(initialCategory);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setCategory(initialCategory);
    setPage(1);
  }, [initialCategory]);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [postCat, setPostCat] = useState<CommunityPostCategory>(
    CommunityPostCategory.COMMUNITY_UPDATES,
  );
  const [visibility, setVisibility] = useState<CommunityPostVisibility>(
    CommunityPostVisibility.PUBLIC,
  );
  const [files, setFiles] = useState<FileList | null>(null);
  const [posting, setPosting] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [uploadCancel, setUploadCancel] = useState<(() => void) | null>(null);
  const [postError, setPostError] = useState<string | null>(null);

  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});

  const isVerified = user?.verificationStatus === 'VERIFIED';

  const { data, isLoading } = useQuery({
    queryKey: ['community-share-posts', category, search, page, user?.id],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), limit: '10' });
      if (category) qs.set('category', category);
      if (search) qs.set('search', search);
      return apiFetch<{ items: Array<any>; meta: { page: number; totalPages: number } }>(
        `/community-share/posts?${qs.toString()}`,
      );
    },
  });

  const categories = [
    { key: '', label: dict.communityShare.catAll },
    { key: CommunityPostCategory.COMMUNITY_UPDATES, label: dict.communityShare.catUpdates },
    { key: CommunityPostCategory.STUDENT_ACHIEVEMENTS, label: dict.communityShare.catAchievements },
    { key: CommunityPostCategory.JOB_OPPORTUNITIES, label: dict.communityShare.catJobs },
    { key: CommunityPostCategory.EDUCATIONAL_INFORMATION, label: dict.communityShare.catEducation },
    { key: CommunityPostCategory.EVENTS_ACTIVITIES, label: dict.communityShare.catEvents },
    { key: CommunityPostCategory.PHOTOS_VIDEOS, label: dict.communityShare.catMedia },
    { key: CommunityPostCategory.GENERAL_INFO, label: dict.communityShare.catGeneral },
  ];

  async function handleCreatePost(e: React.FormEvent) {
    e.preventDefault();
    if (posting) return;
    setPosting(true);
    setPostError(null);
    setUploadPct(files && files.length > 0 ? 0 : null);
    try {
      const fd = new FormData();
      fd.append('title', title);
      fd.append('description', description);
      fd.append('category', postCat);
      fd.append('visibility', visibility);
      if (files) {
        Array.from(files).slice(0, 4).forEach((f) => fd.append('media', f));
      }
      if (files && files.length > 0) {
        const totalSize = Array.from(files)
          .slice(0, 4)
          .reduce((acc, f) => acc + f.size, 0);
        const task = uploadWithProgress('/community-share/posts', fd, {
          fileName:
            files.length === 1
              ? files[0].name
              : `${files.length} community media files`,
          fileSize: totalSize,
          onProgress: (pct) => setUploadPct(pct),
        });
        setUploadCancel(() => task.abort);
        await task.promise;
      } else {
        await apiFetch('/community-share/posts', { method: 'POST', body: fd });
      }
      toast('Post submitted to Community Share.', 'success');
      setTitle('');
      setDescription('');
      setFiles(null);
      setUploadPct(null);
      setUploadCancel(null);
      qc.invalidateQueries({ queryKey: ['community-share-posts'] });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to publish post';
      setPostError(msg);
      toast(msg, 'error');
    } finally {
      setPosting(false);
      setUploadCancel(null);
    }
  }

  async function handleLike(postId: string) {
    if (!user) {
      toast('Please sign in to like posts.', 'info');
      return;
    }
    try {
      await apiFetch(`/community-share/posts/${postId}/like`, { method: 'POST' });
      qc.invalidateQueries({ queryKey: ['community-share-posts'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed', 'error');
    }
  }

  async function handleComment(e: React.FormEvent, postId: string) {
    e.preventDefault();
    const text = (commentInputs[postId] || '').trim();
    if (!text) return;
    try {
      await apiFetch(`/community-share/posts/${postId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: text }),
      });
      setCommentInputs({ ...commentInputs, [postId]: '' });
      qc.invalidateQueries({ queryKey: ['community-share-posts'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to comment', 'error');
    }
  }

  async function handleDelete(postId: string) {
    try {
      await apiFetch(`/community-share/posts/${postId}`, { method: 'DELETE' });
      toast('Post removed.', 'info');
      qc.invalidateQueries({ queryKey: ['community-share-posts'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Delete failed', 'error');
    }
  }

  async function handleReport(postId: string) {
    const reason = window.prompt('Reason for reporting this post:');
    if (!reason) return;
    try {
      await apiFetch(`/community-share/posts/${postId}/report`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      toast('Reported to community moderators.', 'info');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Report failed', 'error');
    }
  }

  function handleCopyShare(postId: string) {
    const url = `${window.location.origin}/gallery?tab=community-share&post=${postId}`;
    navigator.clipboard?.writeText(url);
    toast('Post link copied.', 'success');
  }

  return (
    <div className="space-y-6">
      {isVerified ? (
        <Card className="p-5 sm:p-6">
          <h2 className="text-base font-bold text-[#101D35] mb-3">{dict.communityShare.createPost}</h2>
          <form onSubmit={handleCreatePost} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                aria-label="Submission Category"
                value={postCat}
                onChange={(e) => setPostCat(e.target.value as CommunityPostCategory)}
              >
                {categories.slice(1).map((c) => (
                  <option key={c.key} value={c.key}>{c.label}</option>
                ))}
              </Select>
              <Select
                aria-label="Post Visibility"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as CommunityPostVisibility)}
              >
                <option value={CommunityPostVisibility.PUBLIC}>
                  {dict.communityShare.visibilityPublic}
                </option>
                <option value={CommunityPostVisibility.VERIFIED_MEMBERS}>
                  {dict.communityShare.visibilityMembers}
                </option>
              </Select>
            </div>
            <Input
              required
              placeholder={dict.communityShare.postTitle}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <Textarea
              rows={3}
              required
              placeholder={dict.communityShare.postDescription}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-sm font-medium text-[#101D35] cursor-pointer">
                <ImagePlus className="h-4 w-4 text-[#28745B]" />
                <span>{dict.communityShare.attachMedia}</span>
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                  onChange={(e) => setFiles(e.target.files)}
                  className="hidden"
                />
                {files && files.length > 0 && (
                  <Badge tone="green">{files.length} selected</Badge>
                )}
              </label>
              <ButtonLoader
                type="submit"
                variant="gold"
                loading={posting}
                loadingText={files && files.length > 0 ? 'Uploading & Publishing...' : 'Publishing...'}
              >
                {dict.communityShare.publishPost}
              </ButtonLoader>
            </div>
            {posting && files && files.length > 0 && (
              <UploadLoader
                fileName={files.length === 1 ? files[0].name : `${files.length} media files`}
                fileSize={Array.from(files).reduce((a, f) => a + f.size, 0)}
                progress={uploadPct}
                onCancel={uploadCancel || undefined}
              />
            )}
            <FormLoader
              loading={posting && (!files || files.length === 0)}
              loadingText="Publishing community post..."
              errorMessage={postError}
            />
          </form>
        </Card>
      ) : (
        <Card className="p-4 sm:p-5 bg-white flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[#475569]">{dict.communityShare.verifiedPrompt}</p>
          <Link href={user ? '/profile' : '/login'}>
            <Button size="sm" variant="primary">
              {user ? dict.portal.myProfile : dict.nav.login}
            </Button>
          </Link>
        </Card>
      )}

      <div className="space-y-3">
        <Input
          placeholder="Search community memories & achievements..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <div className="flex gap-2 overflow-x-auto pb-1">
          {categories.map((c) => (
            <button
              key={c.key || 'all'}
              type="button"
              onClick={() => {
                setCategory(c.key);
                setPage(1);
              }}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                category === c.key
                  ? 'bg-[#101D35] text-white border-[#101D35]'
                  : 'bg-white text-[#17243A] border-[#d6cfc0] hover:border-[#101D35]'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading && (
        <div className="space-y-4">
          <CardSkeleton hasImage={false} hasButton={false} lines={3} />
          <CardSkeleton hasImage lines={2} />
        </div>
      )}
      {!isLoading && (!data?.items || data.items.length === 0) && (
        <EmptyState title="No community posts match your filter yet" />
      )}

      <div className="space-y-5">
        {data?.items.map((post) => (
          <Card key={post.id} className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="navy">{post.category}</Badge>
                  {post.isFeatured && (
                    <Badge tone="gold">
                      <Star className="h-3 w-3 mr-1" /> {dict.communityShare.featured}
                    </Badge>
                  )}
                  {post.visibility === CommunityPostVisibility.VERIFIED_MEMBERS && (
                    <Badge tone="green">Members Only</Badge>
                  )}
                </div>
                <h3 className="mt-2 text-lg sm:text-xl font-bold text-[#101D35]">{post.title}</h3>
                <p className="text-xs text-[#475569]">
                  {post.author.fullName} ({post.author.memberNumber})
                  {post.author.city ? ` • ${post.author.city}` : ''} •{' '}
                  {new Date(post.createdAt).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                {post.isMine && (
                  <Button size="sm" variant="ghost" onClick={() => handleDelete(post.id)} aria-label="Delete post">
                    <Trash2 className="h-4 w-4 text-red-700" />
                  </Button>
                )}
                {user && (
                  <Button size="sm" variant="ghost" onClick={() => handleReport(post.id)} aria-label="Report post">
                    <Flag className="h-4 w-4 text-[#475569]" />
                  </Button>
                )}
              </div>
            </div>

            <p className="text-sm sm:text-base text-[#17243A] whitespace-pre-line leading-relaxed">
              {post.description}
            </p>

            {post.media && post.media.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {post.media.map((m: any) =>
                  m.mimeType.startsWith('video/') ? (
                    <video
                      key={m.storageKey}
                      controls
                      preload="metadata"
                      className="w-full rounded-xl border border-[#e5dfd0] max-h-80 bg-black"
                      src={m.url}
                    />
                  ) : (
                    <LazyImage
                      key={m.storageKey}
                      src={m.url}
                      alt={post.title}
                      aspectClass="aspect-[16/10]"
                      containerClassName="rounded-xl border border-[#e5dfd0] max-h-80"
                    />
                  ),
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#efeae0]">
              <Button
                size="sm"
                variant={post.likedByMe ? 'gold' : 'outline'}
                onClick={() => handleLike(post.id)}
              >
                <ThumbsUp className="h-4 w-4" /> {dict.communityShare.like} ({post.likesCount})
              </Button>
              <span className="inline-flex items-center gap-1.5 text-sm text-[#475569]">
                <MessageSquare className="h-4 w-4" /> {post.commentsCount} {dict.communityShare.comment}
              </span>
              <Button size="sm" variant="ghost" onClick={() => handleCopyShare(post.id)}>
                <Share2 className="h-4 w-4" /> {dict.communityShare.share}
              </Button>
            </div>

            <div className="space-y-2 pt-1">
              {post.comments?.map((c: any) => (
                <div key={c.id} className="rounded-lg bg-[#F7F6F2] px-3.5 py-2 text-sm">
                  <span className="font-bold text-[#101D35]">{c.member?.fullName}: </span>
                  <span className="text-[#17243A]">{c.body}</span>
                </div>
              ))}
              {isVerified && (
                <form onSubmit={(e) => handleComment(e, post.id)} className="flex gap-2 pt-1">
                  <Input
                    aria-label="Add comment"
                    placeholder={dict.communityShare.addComment}
                    value={commentInputs[post.id] || ''}
                    onChange={(e) =>
                      setCommentInputs({ ...commentInputs, [post.id]: e.target.value })
                    }
                  />
                  <Button type="submit" size="sm" variant="secondary">
                    {dict.communityShare.comment}
                  </Button>
                </form>
              )}
            </div>
          </Card>
        ))}
      </div>

      {data?.meta && (
        <Pagination page={data.meta.page} totalPages={data.meta.totalPages} onPageChange={setPage} />
      )}
    </div>
  );
}
