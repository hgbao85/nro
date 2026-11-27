// Tập con định dạng JSON của Tiled 1.10+ (.tmj) mà game dùng (A-22). Trường thừa của Tiled được bỏ qua.
import { z } from 'zod';

export const TiledPropertySchema = z.object({
  name: z.string(),
  type: z.string().optional(), // Tiled 1.x luôn ghi; thiếu thì coi là 'string'
  value: z.unknown(),
});
export type TiledProperty = z.infer<typeof TiledPropertySchema>;

const PropertiesSchema = z.array(TiledPropertySchema).optional();

export const TiledObjectSchema = z.object({
  id: z.number().int().nonnegative(),
  name: z.string().default(''),
  type: z.string().optional(),
  x: z.number(),
  y: z.number(),
  width: z.number().default(0),
  height: z.number().default(0),
  rotation: z.number().default(0),
  visible: z.boolean().default(true),
  point: z.boolean().optional(),
  ellipse: z.boolean().optional(),
  polygon: z.array(z.unknown()).optional(),
  polyline: z.array(z.unknown()).optional(),
  text: z.unknown().optional(),
  gid: z.number().optional(),
  properties: PropertiesSchema,
});
export type TiledObject = z.infer<typeof TiledObjectSchema>;

/** Phần chung của mọi layer; phần riêng kiểm theo `type` ở bước đọc layer để báo lỗi đúng chỗ. */
export const TiledLayerBaseSchema = z
  .object({
    id: z.number().int().nonnegative(),
    name: z.string(),
    type: z.string(),
  })
  .passthrough();
export type TiledLayerBase = z.infer<typeof TiledLayerBaseSchema>;

export const TiledTileLayerSchema = z.object({
  id: z.number().int().nonnegative(),
  name: z.string(),
  type: z.literal('tilelayer'),
  width: z.number().int().nonnegative(),
  height: z.number().int().nonnegative(),
  data: z.union([z.array(z.number().int().nonnegative()), z.string()]),
  encoding: z.string().optional(),
  compression: z.string().optional(),
  visible: z.boolean().default(true),
  opacity: z.number().default(1),
  properties: PropertiesSchema,
});
export type TiledTileLayer = z.infer<typeof TiledTileLayerSchema>;

export const TiledObjectGroupSchema = z.object({
  id: z.number().int().nonnegative(),
  name: z.string(),
  type: z.literal('objectgroup'),
  objects: z.array(TiledObjectSchema),
  visible: z.boolean().default(true),
  properties: PropertiesSchema,
});
export type TiledObjectGroup = z.infer<typeof TiledObjectGroupSchema>;

/** Tileset nhúng có đủ trường; tileset ngoài (.tsj) chỉ có `firstgid` + `source` và bị từ chối. */
export const TiledTilesetSchema = z.object({
  firstgid: z.number().int().positive(),
  source: z.string().optional(),
  name: z.string().optional(),
  image: z.string().optional(),
  imagewidth: z.number().int().optional(),
  imageheight: z.number().int().optional(),
  tilewidth: z.number().int().optional(),
  tileheight: z.number().int().optional(),
  tilecount: z.number().int().optional(),
  columns: z.number().int().optional(),
  margin: z.number().int().optional(),
  spacing: z.number().int().optional(),
});
export type TiledTileset = z.infer<typeof TiledTilesetSchema>;

export const TiledMapSchema = z.object({
  type: z.literal('map'),
  version: z.union([z.string(), z.number()]).optional(),
  tiledversion: z.string().optional(),
  orientation: z.string(),
  renderorder: z.string().optional(),
  infinite: z.boolean().default(false),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  tilewidth: z.number().int().positive(),
  tileheight: z.number().int().positive(),
  properties: PropertiesSchema,
  tilesets: z.array(TiledTilesetSchema),
  layers: z.array(TiledLayerBaseSchema),
});
export type TiledMap = z.infer<typeof TiledMapSchema>;
