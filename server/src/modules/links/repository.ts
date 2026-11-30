import prisma from "../../config/prisma.js";
export type CreateLinkData = {
  code: string;
  longUrl: string;
  isCustomAlias: boolean;
  expiresAt: Date | null;
  manageTokenHash: string;
};
export const linksRepository = {
  create(data: CreateLinkData) {
    return prisma.link.create({
      data: {
        code: data.code,
        long_url: data.longUrl,
        is_custom_alias: data.isCustomAlias,
        expires_at: data.expiresAt,
        manage_token_hash: data.manageTokenHash,
      },
      select: {
        code: true,
        long_url: true,
        expires_at: true,
        created_at: true,
      },
    });
  },
  findByCode(code: string) {
    return prisma.link.findUnique({ where: { code } });
  },
};
