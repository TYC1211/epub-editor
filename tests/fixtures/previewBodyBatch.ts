import { createFixture, paths } from './book';

export const bodyBatchSource = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<!DOCTYPE html>',
  '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="zh-CN">',
  '<head><title>批量正文</title><link rel="stylesheet" href="../Styles/book.css" /></head>',
  '<body id="batch-body" class="batch-book" lang="zh-CN" dir="rtl" style="font-size:20px; padding-left:41px; color:rgb(12,23,34)">' +
    '<h1 id="start">完整正文😀</h1><p id="batch-edit" class="accent" data-preview-content="true">批量原文😀</p>' +
    '<p id="batch-mixed">保留<strong>加粗</strong>与 &amp; 原文。</p>' +
    '<table><caption>保留表格</caption><tbody><tr><th>列</th><td>值</td></tr></tbody></table>' +
    '<img src="../Images/pixel.png" alt="测试图片" />' +
    '<p><a id="batch-link" href="two.xhtml#second">前往第二章</a></p></body></html>',
].join('\r\n');
export const bodyBatchEdited = bodyBatchSource.replace('批量原文😀', '批量新文😀');
export const createBodyBatchFixture = () => createFixture({ [paths.one]: bodyBatchSource });
