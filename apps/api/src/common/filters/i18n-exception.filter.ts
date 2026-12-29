import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
} from '@nestjs/common'
import { Request, Response } from 'express'
import { translate } from '../i18n/translations'

@Catch()
export class I18nExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp()
    const response = ctx.getResponse<Response>()
    const request = ctx.getRequest<Request>()

    // Get language from request (default to 'ru')
    const lang = (request.headers['accept-language']?.split(',')[0]?.split('-')[0]) || 'ru'

    let status = HttpStatus.INTERNAL_SERVER_ERROR
    let message = 'error.serverError'
    let details: any = null

    if (exception instanceof HttpException) {
      status = exception.getStatus()
      const exceptionResponse = exception.getResponse()

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse
      } else if (typeof exceptionResponse === 'object' && 'message' in exceptionResponse) {
        const msg = (exceptionResponse as any).message
        message = Array.isArray(msg) ? msg[0] : msg
        details = Array.isArray(msg) ? msg : null
      }
    } else if (exception instanceof Error) {
      message = exception.message
    }

    // Translate the message
    const translatedMessage = translate(message, lang)

    response.status(status).json({
      statusCode: status,
      message: translatedMessage,
      details,
      timestamp: new Date().toISOString(),
      path: request.url,
    })
  }
}
