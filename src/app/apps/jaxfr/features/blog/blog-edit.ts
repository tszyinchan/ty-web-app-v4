import { CommonModule } from '@angular/common';
import {
  Component,
  DoCheck,
  HostListener,
  NgZone,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { DomSanitizer } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import {
  ConfirmDialogTone,
  openConfirmDialog,
} from '../../../../core/components/confirm-dialog/confirm-dialog';
import { AuthService } from '../../../../core/services/auth.service';
import {
  HeaderAction,
  HeaderService,
} from '../../../../core/services/header.service';
import { NotificationService } from '../../../../core/services/notification.service';
import {
  fromDateTimeLocalValue,
  toDateTimeLocalValue,
} from '../../../../core/utils/date-time.util';
import { BlogPost, BlogPostStatus } from './blog.model';
import { BlogService } from './blog.service';
import {
  buildPublicPostUrl,
  formatTagsInput,
  isValidSlug,
  parseTagsInput,
  renderBlogMarkdown,
  toSlug,
} from './blog.util';

interface BlogFormSnapshot {
  item: BlogPost;
  tagsInput: string;
  publishedAtLocal: string;
}

@Component({
  selector: 'app-blog-edit',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
  ],
  templateUrl: './blog-edit.html',
  styleUrl: './blog-edit.scss',
})
export class BlogEdit implements OnInit, OnDestroy, DoCheck {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private dialog = inject(MatDialog);
  private zone = inject(NgZone);
  private headerService = inject(HeaderService);
  private authService = inject(AuthService);
  private notification = inject(NotificationService);
  private sanitizer = inject(DomSanitizer);
  readonly blogService = inject(BlogService);

  readonly BlogPostStatus = BlogPostStatus;

  currentId: string | null = null;
  item = signal<BlogPost | null>(null);
  tagsInput = '';
  publishedAtLocal = '';

  slugManuallyEdited = false;
  originalSlug = '';
  originalStatus: BlogPostStatus = BlogPostStatus.Draft;
  originalSnapshotStr = signal<string>('');

  isDirty = signal(false);
  isSaveDisabled = signal(true);
  isPublishActionDisabled = signal(true);

  slugDraft = signal('');
  bodyDraft = signal('');
  statusDraft = signal<BlogPostStatus>(BlogPostStatus.Draft);

  publicUrl = computed(() => buildPublicPostUrl(this.slugDraft()));
  slugValid = computed(() => isValidSlug(this.slugDraft()));
  slugChangeWarning = computed(
    () =>
      !!this.currentId &&
      this.originalStatus === BlogPostStatus.Published &&
      !!this.originalSlug &&
      this.slugDraft().trim() !== this.originalSlug,
  );
  canOpenLiveUrl = computed(
    () =>
      !!this.currentId &&
      this.originalStatus === BlogPostStatus.Published &&
      this.slugValid() &&
      !this.slugChangeWarning(),
  );

  /**
   * renderBlogMarkdown runs marked output through DOMPurify with an explicit
   * tag/attribute/URI allowlist before bypassSecurityTrustHtml.
   */
  previewHtml = computed(() =>
    this.sanitizer.bypassSecurityTrustHtml(renderBlogMarkdown(this.bodyDraft())),
  );

  syncStatus = computed<'loading' | 'up-to-date' | 'unsaved' | 'none'>(() => {
    if (this.blogService.loading()) return 'loading';
    if (this.isDirty()) return 'unsaved';
    if (this.currentId) return 'up-to-date';
    return 'none';
  });

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): boolean {
    if (this.isDirty()) {
      event.preventDefault();
      return false;
    }
    return true;
  }

  private buildSnapshot(): string {
    const current = this.item();
    if (!current) return '';
    const snapshot: BlogFormSnapshot = {
      item: current,
      tagsInput: this.tagsInput,
      publishedAtLocal: this.publishedAtLocal,
    };
    return JSON.stringify(snapshot);
  }

  ngDoCheck(): void {
    const current = this.item();
    const original = this.originalSnapshotStr();

    if (!current || !original) {
      if (!this.isSaveDisabled()) this.isSaveDisabled.set(true);
      if (!this.isPublishActionDisabled()) {
        this.isPublishActionDisabled.set(true);
      }
      return;
    }

    const currentlyDirty = this.buildSnapshot() !== original;
    if (this.isDirty() !== currentlyDirty) {
      this.isDirty.set(currentlyDirty);
    }

    const invalid =
      !current.title.trim() || !isValidSlug(current.slug);

    const saveDisabled =
      this.blogService.loading() ||
      invalid ||
      (!!this.currentId && !currentlyDirty);
    if (this.isSaveDisabled() !== saveDisabled) {
      this.isSaveDisabled.set(saveDisabled);
    }

    const publishActionDisabled = this.blogService.loading() || invalid;
    if (this.isPublishActionDisabled() !== publishActionDisabled) {
      this.isPublishActionDisabled.set(publishActionDisabled);
    }
  }

  async ngOnInit(): Promise<void> {
    this.currentId = this.route.snapshot.paramMap.get('id');
    this.updateHeader();

    if (this.currentId) {
      const loaded = await this.blogService.fetchPostById(this.currentId);
      this.zone.run(() => {
        if (!loaded) {
          this.router.navigate(['/blog/list']);
          return;
        }
        this.applyLoadedPost(loaded);
      });
    } else {
      const userId = this.authService.userProfile()?.user_id ?? null;
      const fresh: BlogPost = {
        tb_tyapp_blog_pst_id: '',
        slug: '',
        title: '',
        summary: '',
        body: '',
        private_notes: null,
        tags: [],
        status: BlogPostStatus.Draft,
        published_at: null,
        remarks: null,
        manage_user_id: userId,
      };
      this.slugManuallyEdited = false;
      this.applyLoadedPost(fresh, false);
    }
  }

  private applyLoadedPost(post: BlogPost, isExisting = true): void {
    const cloned: BlogPost = structuredClone(post);
    this.item.set(cloned);
    this.tagsInput = formatTagsInput(cloned.tags);
    this.publishedAtLocal = toDateTimeLocalValue(cloned.published_at);
    this.slugDraft.set(cloned.slug);
    this.bodyDraft.set(cloned.body);
    this.statusDraft.set(cloned.status);
    this.originalSlug = isExisting ? cloned.slug : '';
    this.originalStatus = isExisting ? cloned.status : BlogPostStatus.Draft;
    if (isExisting) {
      this.slugManuallyEdited = true;
    }
    this.originalSnapshotStr.set(this.buildSnapshot());
    this.isDirty.set(false);
    this.updateHeader();
  }

  private updateHeader(): void {
    const isPublished = this.statusDraft() === BlogPostStatus.Published;
    const actions: HeaderAction[] = [];

    if (this.currentId) {
      actions.push({
        label: 'Delete',
        icon: 'delete',
        type: 'secondary',
        disabled: this.blogService.loading,
        onClick: () => void this.onDelete(),
      });
    }

    actions.push({
      label: isPublished ? 'Unpublish' : 'Publish',
      icon: isPublished ? 'unpublished' : 'publish',
      type: 'secondary',
      disabled: this.isPublishActionDisabled,
      onClick: () =>
        void this.onSaveWithStatus(
          isPublished ? BlogPostStatus.Draft : BlogPostStatus.Published,
        ),
    });

    actions.push({
      label: 'Save',
      icon: 'check',
      type: 'primary',
      disabled: this.isSaveDisabled,
      onClick: () => void this.onSave(),
    });

    this.headerService.setConfig({
      title: this.currentId ? 'Edit Post' : 'New Post',
      backLink: '/blog/list',
      syncStatus: this.syncStatus,
      actions,
    });
  }

  onTitleChange(value: string): void {
    const current = this.item();
    if (!current || this.slugManuallyEdited) return;
    const suggested = toSlug(value);
    current.slug = suggested;
    this.slugDraft.set(suggested);
  }

  onSlugChange(value: string): void {
    this.slugManuallyEdited = true;
    this.slugDraft.set(value);
  }

  onResetSlugFromTitle(): void {
    const current = this.item();
    if (!current) return;
    const suggested = toSlug(current.title);
    current.slug = suggested;
    this.slugDraft.set(suggested);
    this.slugManuallyEdited = false;
  }

  onBodyChange(value: string): void {
    this.bodyDraft.set(value);
  }

  onStatusChange(status: BlogPostStatus): void {
    const current = this.item();
    if (!current) return;
    if (status === BlogPostStatus.Published && !this.publishedAtLocal.trim()) {
      this.publishedAtLocal = toDateTimeLocalValue(new Date().toISOString());
    }
    this.statusDraft.set(status);
    this.updateHeader();
  }

  clearPublishedAt(): void {
    this.publishedAtLocal = '';
  }

  async onSave(): Promise<void> {
    const current = this.item();
    if (!current) return;
    await this.persist(current.status);
  }

  async onSaveWithStatus(targetStatus: BlogPostStatus): Promise<void> {
    const current = this.item();
    if (!current) return;

    const message =
      targetStatus === BlogPostStatus.Published
        ? 'Blog post published'
        : 'Blog post unpublished (saved as draft)';
    await this.persist(targetStatus, message);
  }

  private async persist(
    targetStatus: BlogPostStatus,
    successMessage?: string,
  ): Promise<void> {
    const current = this.item();
    if (!current) return;

    const title = current.title.trim();
    const slug = current.slug.trim().toLowerCase();

    if (!title) {
      this.notification.handleError('Validation Error', 'Title is required.');
      return;
    }
    if (!isValidSlug(slug)) {
      this.notification.handleError(
        'Validation Error',
        'Slug must be lowercase kebab-case (e.g. oauth-account-picker).',
      );
      return;
    }

    let publishedAt = fromDateTimeLocalValue(this.publishedAtLocal);
    if (targetStatus === BlogPostStatus.Published && !publishedAt) {
      publishedAt = new Date().toISOString();
    }

    const payload: Partial<BlogPost> = {
      ...current,
      title,
      slug,
      summary: current.summary.trim(),
      tags: parseTagsInput(this.tagsInput),
      status: targetStatus,
      published_at: publishedAt,
      private_notes: current.private_notes?.trim() ? current.private_notes : null,
      remarks: current.remarks?.trim() ? current.remarks : null,
    };

    const wasNew = !this.currentId;
    const saved = await this.blogService.savePost(payload, successMessage);
    if (!saved) return;

    this.zone.run(() => {
      this.currentId = saved.tb_tyapp_blog_pst_id;
      this.applyLoadedPost(saved, true);
      if (wasNew) {
        this.router.navigate(['/blog/edit', saved.tb_tyapp_blog_pst_id], {
          replaceUrl: true,
        });
      }
    });
  }

  async onDelete(): Promise<void> {
    if (!this.currentId) return;
    const current = this.item();
    const confirmed = await openConfirmDialog(this.dialog, {
      message: `Soft-delete "${current?.title ?? 'this post'}"?`,
      tone: ConfirmDialogTone.Delete,
    });
    if (!confirmed) return;

    const ok = await this.blogService.deletePost(this.currentId);
    if (ok) {
      this.isDirty.set(false);
      this.router.navigate(['/blog/list']);
    }
  }

  ngOnDestroy(): void {
    this.headerService.clear();
  }
}
