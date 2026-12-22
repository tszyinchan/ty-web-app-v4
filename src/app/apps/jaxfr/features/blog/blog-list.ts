import { CommonModule, DatePipe } from '@angular/common';
import {
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import {
  ConfirmDialogTone,
  openConfirmDialog,
} from '../../../../core/components/confirm-dialog/confirm-dialog';
import { HeaderService } from '../../../../core/services/header.service';
import { BlogPost, BlogPostStatus } from './blog.model';
import { BlogService } from './blog.service';

export type BlogStatusFilter = 'all' | 'draft' | 'published';

@Component({
  selector: 'app-blog-list',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    RouterModule,
    FormsModule,
    MatButtonModule,
    MatChipsModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  templateUrl: './blog-list.html',
  styleUrl: './blog-list.scss',
})
export class BlogList implements OnInit, OnDestroy {
  readonly blogService = inject(BlogService);
  private headerService = inject(HeaderService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private dialog = inject(MatDialog);

  readonly BlogPostStatus = BlogPostStatus;

  searchQuery = signal<string>('');
  statusFilter = signal<BlogStatusFilter>('all');

  filteredPosts = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    const filter = this.statusFilter();

    return this.blogService.posts().filter((post) => {
      if (filter === 'draft' && post.status !== BlogPostStatus.Draft) {
        return false;
      }
      if (filter === 'published' && post.status !== BlogPostStatus.Published) {
        return false;
      }
      if (!q) return true;

      const inTags = (post.tags ?? []).some((t) =>
        t.toLowerCase().includes(q),
      );
      return (
        post.title.toLowerCase().includes(q) ||
        post.summary.toLowerCase().includes(q) ||
        post.slug.toLowerCase().includes(q) ||
        inTags
      );
    });
  });

  ngOnInit(): void {
    const isLoading = computed(() => this.blogService.loading());

    this.headerService.setConfig({
      title: 'Blog',
      backLink: '/welcome',
      actions: [
        {
          label: 'Refresh',
          icon: 'refresh',
          type: 'secondary',
          disabled: isLoading,
          onClick: () => this.onRefresh(),
        },
        {
          label: 'New Post',
          icon: 'add',
          type: 'primary',
          disabled: isLoading,
          onClick: () =>
            this.router.navigate(['../new'], { relativeTo: this.route }),
        },
      ],
    });

    void this.blogService.fetchAllPosts();
  }

  onRefresh(): void {
    void this.blogService.fetchAllPosts(true);
  }

  setStatusFilter(filter: BlogStatusFilter): void {
    this.statusFilter.set(filter);
  }

  async onDelete(post: BlogPost): Promise<void> {
    const confirmed = await openConfirmDialog(this.dialog, {
      message: `Soft-delete "${post.title}"?`,
      tone: ConfirmDialogTone.Delete,
    });
    if (!confirmed) return;
    await this.blogService.deletePost(post.tb_tyapp_blog_pst_id);
  }

  ngOnDestroy(): void {
    this.headerService.clear();
  }
}
