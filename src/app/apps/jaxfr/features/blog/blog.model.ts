export enum BlogPostStatus {
  Draft = 0,
  Published = 1,
}

export interface BlogPost {
  tb_tyapp_blog_pst_id: string;
  tb_tyapp_blog_pst_seq_no?: number;
  slug: string;
  title: string;
  summary: string;
  body: string;
  private_notes: string | null;
  tags: string[];
  status: BlogPostStatus;
  published_at: string | null;
  remarks: string | null;
  manage_user_id: string | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface BlogPostPublic {
  slug: string;
  title: string;
  summary: string;
  body: string;
  tags: string[];
  published_at: string | null;
  updated_at: string;
}
