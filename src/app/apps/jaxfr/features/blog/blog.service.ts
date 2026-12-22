import { Injectable, NgZone, inject, signal } from '@angular/core';
import { NotificationService } from '../../../../core/services/notification.service';
import { SupabaseService } from '../../../../core/services/supabase.service';
import { BlogPost, BlogPostStatus } from './blog.model';

interface PostgresErrorLike {
  code?: string;
  message?: string;
}

const PG_UNIQUE_VIOLATION = '23505';

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  return (error as PostgresErrorLike).code === PG_UNIQUE_VIOLATION;
}

@Injectable({ providedIn: 'root' })
export class BlogService {
  private supabase = inject(SupabaseService).client;
  private notification = inject(NotificationService);
  private zone = inject(NgZone);

  posts = signal<BlogPost[]>([]);
  loading = signal(false);

  async fetchAllPosts(force = false): Promise<void> {
    if (this.posts().length > 0 && !force) return;

    this.loading.set(true);
    try {
      const { data, error } = await this.supabase
        .from('tyapp_blog_post')
        .select('*')
        .is('deleted_at', null)
        .order('published_at', { ascending: false, nullsFirst: false })
        .order('updated_at', { ascending: false });

      if (error) throw error;

      this.zone.run(() => {
        this.posts.set((data as BlogPost[] | null) ?? []);
        this.loading.set(false);
      });
    } catch (error: unknown) {
      this.notification.handleError('Fetch Blog Posts Failed', error);
      this.zone.run(() => this.loading.set(false));
    }
  }

  async fetchPostById(id: string): Promise<BlogPost | null> {
    this.loading.set(true);
    try {
      const { data, error } = await this.supabase
        .from('tyapp_blog_post')
        .select('*')
        .eq('tb_tyapp_blog_pst_id', id)
        .is('deleted_at', null)
        .single();

      if (error) throw error;

      return this.zone.run(() => {
        this.loading.set(false);
        return data as BlogPost;
      });
    } catch (error: unknown) {
      this.notification.handleError('Fetch Blog Post Failed', error);
      return this.zone.run(() => {
        this.loading.set(false);
        return null;
      });
    }
  }

  async savePost(
    postData: Partial<BlogPost>,
    successMessage?: string,
  ): Promise<BlogPost | null> {
    const isNew = !postData.tb_tyapp_blog_pst_id;
    const {
      tb_tyapp_blog_pst_seq_no,
      created_at,
      updated_at,
      deleted_at,
      ...rest
    } = postData;

    const payload = isNew
      ? (() => {
          const { tb_tyapp_blog_pst_id, ...insertFields } = rest;
          return insertFields;
        })()
      : rest;

    this.loading.set(true);

    const query = isNew
      ? this.supabase
          .from('tyapp_blog_post')
          .insert(payload)
          .select()
          .single()
      : this.supabase
          .from('tyapp_blog_post')
          .update(payload)
          .eq('tb_tyapp_blog_pst_id', postData.tb_tyapp_blog_pst_id)
          .is('deleted_at', null)
          .select()
          .single();

    try {
      const { data, error } = await query;
      if (error) throw error;

      return this.zone.run(() => {
        const saved = data as BlogPost;
        this.posts.update((list) =>
          isNew
            ? [saved, ...list]
            : list.map((item) =>
                item.tb_tyapp_blog_pst_id === saved.tb_tyapp_blog_pst_id
                  ? saved
                  : item,
              ),
        );
        this.loading.set(false);
        const defaultMsg =
          saved.status === BlogPostStatus.Published
            ? 'Blog post saved (Published)'
            : 'Blog post saved';
        this.notification.showSuccess(successMessage ?? defaultMsg);
        return saved;
      });
    } catch (error: unknown) {
      if (isUniqueViolation(error)) {
        this.notification.handleError(
          'Save Failed',
          `Slug "${postData.slug ?? ''}" is already used by another post.`,
        );
      } else {
        this.notification.handleError('Save Failed', error);
      }
      return this.zone.run(() => {
        this.loading.set(false);
        return null;
      });
    }
  }

  async deletePost(id: string): Promise<boolean> {
    this.loading.set(true);
    try {
      const { error } = await this.supabase.rpc(
        'tyapp_blog_post_soft_delete_single_record',
        { record_id: id },
      );
      if (error) throw error;

      return this.zone.run(() => {
        this.posts.update((list) =>
          list.filter((item) => item.tb_tyapp_blog_pst_id !== id),
        );
        this.loading.set(false);
        this.notification.showSuccess('Blog post deleted');
        return true;
      });
    } catch (error: unknown) {
      this.notification.handleError('Delete Failed', error);
      return this.zone.run(() => {
        this.loading.set(false);
        return false;
      });
    }
  }
}
